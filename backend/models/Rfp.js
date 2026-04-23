const mongoose = require('mongoose');

const ItemSchema = new mongoose.Schema({
  name: String,
  quantity: Number,
  specifications: String
});

const RfpSchema = new mongoose.Schema({
  title: String,
  description: String,
  budget: Number,
  delivery_timeline: String,
  items: [ItemSchema],
  payment_terms: String,
  warranty: String,
  createdAt: { 
    type: Date, 
    default: Date.now 
  },
  // Caches the last AI comparison so we don't re-run unless new proposals arrive
  lastAnalysis: {
    data: { type: Object, default: null },          // full ComparisonResponse from AI
    previousData: { type: Object, default: null },  // previous snapshot for "past analysis" display
    proposalCount: { type: Number, default: 0 },    // how many proposals existed when analysis ran
    analyzedAt: { type: Date, default: null }
  }
});

module.exports = mongoose.model('RFP', RfpSchema);
