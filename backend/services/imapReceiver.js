const Imap = require('node-imap');
const { simpleParser } = require('mailparser');
const Proposal = require('../models/Proposal');
const Vendor = require('../models/Vendor');
const ai = require('./aiService');

let imapConfig = {
  user: process.env.IMAP_USER,
  password: process.env.IMAP_PASS,
  host: process.env.IMAP_HOST,
  port: parseInt(process.env.IMAP_PORT),
  tls: true,
  tlsOptions: { rejectUnauthorized: false }
};

async function bufferFromAttachment(att) {
  if (!att) return null;
  if (Buffer.isBuffer(att.content)) return att.content;
  if (att.content && typeof att.content.pipe === 'function') {
    const chunks = [];
    return new Promise((resolve, reject) => {
      att.content.on('data', c => chunks.push(c));
      att.content.on('end', () => resolve(Buffer.concat(chunks)));
      att.content.on('error', reject);
    });
  }
  return null;
}

async function extractPdfTextFromAttachment(att) {
  try {
    const pdfjsLib = require('pdfjs-dist/legacy/build/pdf.mjs');
    const buf = await bufferFromAttachment(att);
    if (!buf) {
      console.warn('Attachment buffer empty for', att.filename);
      return null;
    }

    const uint8 = new Uint8Array(buf);
    const loadingTask = pdfjsLib.getDocument({ data: uint8 });
    const pdf = await loadingTask.promise;

    const maxPages = pdf.numPages || 0;
    let fullText = '';

    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const strings = content.items.map(i => (i.str || '')).filter(Boolean);
      fullText += strings.join(' ') + '\n';
    }

    const text = fullText.trim();
    if (text && text.length > 10) return text;
    return null;
  } catch (err) {
    console.warn('PDF extract error for', att?.filename, err && err.message);
    return null;
  }
}


async function processMessage(mail) {
  try {
    const from = (mail.from && mail.from.value && mail.from.value[0]) || {};
    const senderEmail = from.address;

    if (!senderEmail) {
      console.warn('IMAP: Received email with no sender address — skipping.');
      return;
    }

    const subject = mail.subject || '';
    const rfpIdMatch = subject.match(/\[rfpId:(.+?)\]/);
    const rfpId = rfpIdMatch ? rfpIdMatch[1].trim() : null;

    if (!rfpId) {
      console.log('IMAP: No rfpId found in subject, skipping:', subject);
      return;
    }

    // Find vendor by email
    const vendor = await Vendor.findOne({ email: senderEmail });
    if (!vendor) {
      console.log('IMAP: Unknown vendor replied:', senderEmail);
      return;
    }

    // Check for duplicate proposal (same vendor + rfp)
    const existing = await Proposal.findOne({ rfpId, vendorId: vendor._id });
    if (existing) {
      console.log(`IMAP: Duplicate proposal from ${senderEmail} for rfpId ${rfpId} — updating existing.`);
    }

    let bodyText = (mail.text || (mail.html ? mail.html.replace(/<[^>]+>/g, '') : '') || '').trim();

    // Process PDF attachments
    let attachmentsText = '';
    if (Array.isArray(mail.attachments) && mail.attachments.length) {
      for (const att of mail.attachments) {
        const looksLikePdf = (att.filename && att.filename.toLowerCase().endsWith('.pdf')) ||
                             (att.contentType && att.contentType.toLowerCase().includes('pdf'));
        if (looksLikePdf) {
          const pdfText = await extractPdfTextFromAttachment(att);
          if (pdfText) {
            attachmentsText += '\n\n' + pdfText;
          } else {
            attachmentsText += `\n\n[PDF ATTACHMENT: ${att.filename} — no extractable text; requires manual review]`;
          }
        }
      }
    }

    if (attachmentsText) {
      bodyText = (bodyText + '\n\n' + attachmentsText).trim();
    }

    if (!bodyText) {
      console.warn('IMAP: Empty email body from', senderEmail);
      return;
    }

    const parsed = await ai.parseVendorResponse(bodyText);

    const proposalData = {
      rfpId,
      vendorId: vendor._id,
      price: parsed.price || null,
      delivery: parsed.delivery || parsed.delivery_timeline || null,
      warranty: parsed.warranty || null,
      terms: parsed.payment_terms || parsed.terms || null,
      items: parsed.items || [],
      parsed_data: parsed,
      raw_email: { bodyText }
    };

    if (existing) {
      // Update existing proposal instead of creating duplicate
      await Proposal.findByIdAndUpdate(existing._id, proposalData);
      console.log('IMAP: Updated existing proposal from', vendor.email);
    } else {
      const proposal = new Proposal(proposalData);
      await proposal.save();
      console.log('IMAP: Saved new proposal from', vendor.email);
    }

  } catch (err) {
    console.error('IMAP: Error processing message:', err.message, err.stack);
  }
}


function start() {
  if (!process.env.IMAP_USER || !process.env.IMAP_PASS || !process.env.IMAP_HOST) {
    console.warn('IMAP: Missing IMAP configuration — email listening disabled.');
    return;
  }

  const imap = new Imap(imapConfig);

  function openInbox(cb) {
    imap.openBox('INBOX', false, cb);
  }

  imap.once('ready', function () {
    console.log('IMAP: Connected and ready.');
    openInbox(function (err, box) {
      if (err) {
        console.error('IMAP: Failed to open INBOX:', err.message);
        return;
      }

      console.log(`IMAP: Watching INBOX (${box.messages.total} messages).`);

      imap.on('mail', function (numNewMsgs) {
        console.log(`IMAP: ${numNewMsgs} new message(s) received.`);
        const total = box.messages.total;
        const start = Math.max(1, total - numNewMsgs + 1);
        const fetch = imap.seq.fetch(`${start}:${total}`, { bodies: '', struct: true });

        fetch.on('message', function (msg) {
          msg.on('body', function (stream) {
            simpleParser(stream)
              .then(processMessage)
              .catch(err => console.error('IMAP: simpleParser error:', err.message));
          });
          msg.once('error', err => console.error('IMAP: Message error:', err.message));
        });

        fetch.once('error', err => console.error('IMAP: Fetch error:', err.message));
      });
    });
  });

  imap.once('error', function (err) {
    console.error('IMAP connection error:', err.message);
    // Attempt reconnect after 30s
    setTimeout(() => {
      console.log('IMAP: Attempting reconnect...');
      start();
    }, 30000);
  });

  imap.once('end', function () {
    console.log('IMAP: Connection ended.');
  });

  imap.connect();
}

module.exports = { start };