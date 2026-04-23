const express = require('express');

const router = express.Router();
const ai = require('../services/aiService');
const RFP = require('../models/Rfp');
const Proposal = require('../models/Proposal');
const mongoose = require('mongoose');


/**
 * GET /proposals/inbox
 * Returns all proposals sorted by newest first.
 */
router.get('/inbox', async (req, res) => {
  try {
    const proposals = await Proposal.find()
      .populate('vendorId')
      .sort({ createdAt: -1 });

    // Return empty array — don't 404 if no proposals yet
    res.json(proposals || []);
  } catch (err) {
    console.error('Inbox fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch proposals inbox.' });
  }
});


/**
 * GET /proposals/:id
 * Get all proposals for a specific RFP, sorted newest first.
 */
router.get('/:id', async (req, res) => {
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
    res.status(500).json({ error: 'Failed to fetch proposals.' });
  }
});


/**
 * GET /proposals/:id/comparison
 * AI comparison of all proposals for an RFP.
 * Uses cached analysis if the proposal count hasn't changed since last run.
 */
router.get('/:id/comparison', async (req, res) => {
  try {
    const rfpId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(rfpId)) {
      return res.status(400).json({ success: false, message: "Invalid RFP ID" });
    }

    // Fetch RFP + proposals in parallel
    const [rfp, proposals] = await Promise.all([
      RFP.findById(rfpId),
      Proposal.find({ rfpId }).populate('vendorId', 'name')
    ]);

    if (!rfp) {
      return res.status(404).json({ success: false, message: "RFP not found" });
    }

    if (!proposals || proposals.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No proposals found for this RFP. Waiting for vendors to respond."
      });
    }

    if (proposals.length < 2) {
      return res.status(200).json({
        success: true,
        singleProposal: true,
        cached: false,
        proposals: proposals.map(p => ({
          vendorId: p.vendorId._id.toString(),
          vendorName: p.vendorId.name,
          price: p.price ?? null,
          delivery: p.delivery ?? null,
          warranty: p.warranty ?? null,
          notes: p.parsed_data?.notes ?? null,
          parsed_data: p.parsed_data ?? {}
        })),
        analysis: null
      });
    }

    const currentCount = proposals.length;
    const lastAnalysis = rfp.lastAnalysis || {};

    // ─── Return cached analysis if proposal count hasn't changed ─────────────
    if (
      lastAnalysis.data &&
      lastAnalysis.proposalCount === currentCount
    ) {
      return res.json({
        success: true,
        cached: true,
        proposals: lastAnalysis.data.proposals,
        analysis: lastAnalysis.data.analysis,
        previousAnalysis: null,      // no previous when returning cache
        analyzedAt: lastAnalysis.analyzedAt
      });
    }

    // ─── New analysis needed ──────────────────────────────────────────────────
    const structuredProposals = proposals.map(p => ({
      vendorId: p.vendorId._id.toString(),
      vendorName: p.vendorId.name,
      price: p.price ?? null,
      delivery: p.delivery ?? null,
      warranty: p.warranty ?? null,
      notes: p.parsed_data?.notes ?? null,
      parsed_data: p.parsed_data ?? {}
    }));

    const aiRes = await ai.compareProposals(rfp.toObject(), structuredProposals);

    if (!aiRes || typeof aiRes !== "object") {
      return res.status(500).json({
        success: false,
        message: "AI comparison failed. Please try again.",
        analysis: null
      });
    }

    const newAnalysisData = {
      proposals: structuredProposals,
      analysis: aiRes
    };

    // Snapshot previous analysis before overwriting
    const previousAnalysis = lastAnalysis.data || null;

    // Save new analysis to RFP document
    await RFP.findByIdAndUpdate(rfpId, {
      lastAnalysis: {
        data: newAnalysisData,
        previousData: previousAnalysis,
        proposalCount: currentCount,
        analyzedAt: new Date()
      }
    });

    return res.json({
      success: true,
      cached: false,
      proposals: structuredProposals,
      analysis: aiRes,
      previousAnalysis: previousAnalysis,   // Shown as "Past Analysis" in UI
      analyzedAt: new Date()
    });

  } catch (err) {
    console.error("Comparison error:", err.message);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: err.message
    });
  }
});


module.exports = router;