const express = require('express');

const router = express.Router();
const ai = require('../services/aiService');
const RFP = require('../models/Rfp');
const mongoose = require('mongoose');

const emailService = require('../services/emailService');
const Vendor = require('../models/Vendor');
const Proposal = require('../models/Proposal');


/**
 * POST /rfp/create
 * Generates RFP via AI only — does NOT save to DB yet.
 * Returns the structured JSON for user to review/edit.
 */
router.post("/create", async (req, res) => {
  try {
    const { naturalLanguageDescription, forceCreate = false } = req.body;

    if (!naturalLanguageDescription || typeof naturalLanguageDescription !== 'string' || naturalLanguageDescription.trim().length < 10) {
      return res.status(400).json({
        error: "Invalid input. Please provide a meaningful RFP description (at least 10 characters)."
      });
    }

    const structuredRFP = await ai.toRFP(naturalLanguageDescription);

    if (!structuredRFP) {
      return res.status(500).json({ message: "AI failed to generate a structured RFP. Please try again." });
    }

    if (structuredRFP.error) {
      return res.status(400).json({ message: structuredRFP.message || "Invalid procurement input." });
    }

    if (
      !structuredRFP.title ||
      structuredRFP.title.toLowerCase().includes("unable to extract") ||
      structuredRFP.title.toLowerCase().includes("unspecified procurement request")
    ) {
      return res.status(400).json({
        message: "Unable to process the input. Please provide a valid RFP description."
      });
    }

    if (!structuredRFP.items || structuredRFP.items.length === 0) {
      return res.status(400).json({
        message: "The RFP must contain at least one line item."
      });
    }

    // Duplicate check (against existing saved RFPs) 
    if (!forceCreate) {
      const itemNames = structuredRFP.items.map(item => item.name);
      const existingrfp = await RFP.findOne({
        items: { $elemMatch: { name: { $in: itemNames } } },
        budget: structuredRFP.budget
      });

      if (existingrfp) {
        return res.status(200).json({
          isDuplicate: true,
          message: "An RFP with similar items and budget already exists. Do you want to create a new one?",
          existingRFP: existingrfp,
          draft: structuredRFP   // return the AI draft so the frontend can re-use it if needed
        });
      }
    }

    // Return AI-generated JSON — NOT saved to DB yet
    return res.status(200).json({ draft: structuredRFP });

  } catch (err) {
    console.error("RFP create error:", err);
    return res.status(500).json({ error: "Internal server error. Please try again." });
  }
});


/**
 * POST /rfp/confirm
 * Saves a reviewed/edited RFP draft to the database.
 * This is called when the user clicks "Confirm & Select Vendors".
 */
router.post("/confirm", async (req, res) => {
  try {
    const { rfpData } = req.body;

    if (!rfpData || !rfpData.title) {
      return res.status(400).json({ error: "Invalid RFP data. Title is required." });
    }

    if (!rfpData.items || rfpData.items.length === 0) {
      return res.status(400).json({ error: "The RFP must contain at least one line item." });
    }

    const newRFP = new RFP(rfpData);
    await newRFP.save();

    return res.status(201).json(newRFP);

  } catch (err) {
    console.error("RFP confirm error:", err);
    return res.status(500).json({ error: "Failed to save RFP. Please try again." });
  }
});


/**
 * GET /rfp
 * Returns all RFPs sorted newest first.
 */
router.get('/', async (req, res) => {
  try {
    const rfps = await RFP.find().sort({ createdAt: -1 });
    if (!rfps || rfps.length === 0) {
      return res.status(200).json([]);  // Return empty array, not 404
    }
    res.json(rfps);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch RFPs." });
  }
});


/**
 * GET /rfp/:id
 * Find RFP by ID.
 */
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid RFP ID' });
    }
    const r = await RFP.findById(req.params.id);
    if (!r) {
      return res.status(404).json({ message: 'RFP not found' });
    }
    res.json(r);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch RFP." });
  }
});


/**
 * POST /rfp/:id/send
 * Send RFP emails to selected vendors.
 */
router.post('/:id/send', async (req, res) => {
  const { vendorIds } = req.body;

  if (!vendorIds || !Array.isArray(vendorIds) || vendorIds.length === 0) {
    return res.status(400).json({ error: "Please select at least one vendor." });
  }

  try {
    const rfp = await RFP.findById(req.params.id);
    if (!rfp) {
      return res.status(404).json({ error: "RFP not found." });
    }

    const vendors = await Vendor.find({ _id: { $in: vendorIds } });
    if (!vendors || vendors.length === 0) {
      return res.status(404).json({ error: "No valid vendors found." });
    }

    const html = emailService.buildRfpHtml(rfp);
    const results = [];

    for (const v of vendors) {
      try {
        await emailService.sendRfpEmail(v, rfp, html);
        results.push({ vendor: v.name, status: 'sent' });
      } catch (emailErr) {
        console.error(`Failed to send email to ${v.email}:`, emailErr.message);
        results.push({ vendor: v.name, status: 'failed', error: emailErr.message });
      }
    }

    res.json({ message: 'RFP emails processed', results });
  } catch (err) {
    console.error("Send RFP error:", err);
    res.status(500).json({ error: "Failed to send RFP emails." });
  }
});


/**
 * GET /rfp/:id/proposals
 * Get all proposals for a specific RFP.
 */
router.get('/:id/proposals', async (req, res) => {
  try {
    const proposals = await Proposal.find({ rfpId: req.params.id })
      .populate('vendorId')
      .sort({ createdAt: -1 });

    if (!proposals || proposals.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No proposals found for this RFP'
      });
    }
    res.json(proposals);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch proposals." });
  }
});


/**
 * PATCH /rfp/:id
 * Update allowed RFP fields.
 */
router.patch('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid RFP ID" });
    }

    const allowed = ["title", "description", "budget", "delivery_timeline", "payment_terms", "warranty", "items"];
    const updates = {};
    for (let key of allowed) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: "No valid fields to update" });
    }

    const updated = await RFP.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
      context: "query"
    });

    if (!updated) {
      return res.status(404).json({ success: false, message: "RFP not found" });
    }

    return res.json({ success: true, data: updated });

  } catch (err) {
    console.error("RFP update error:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
});


/**
 * DELETE /rfp/:id
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid RFP ID" });
    }

    const deleted = await RFP.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({ success: false, message: "RFP not found" });
    }

    return res.json({ success: true, message: "RFP deleted successfully" });

  } catch (err) {
    console.error("Delete RFP error:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
});


module.exports = router;