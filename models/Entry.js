const mongoose = require('mongoose');

// The three stationery designs a writer can pick from.
const DESIGNS = ['parchment', 'airmail', 'blush'];

const LIMITS = {
  to: 40,
  subject: 80,
  body: 2000,
};

const entrySchema = new mongoose.Schema(
  {
    // Who the letter is addressed to (a first name, a nickname, "Mom", "my 8th grade self"...)
    to: { type: String, required: true, trim: true, maxlength: LIMITS.to },
    subject: { type: String, required: true, trim: true, maxlength: LIMITS.subject },
    body: { type: String, required: true, trim: true, maxlength: LIMITS.body },
    design: { type: String, enum: DESIGNS, default: 'parchment' },
  },
  { timestamps: true } // adds createdAt / updatedAt (used as the "postmark")
);

module.exports = mongoose.model('Entry', entrySchema);
module.exports.DESIGNS = DESIGNS;
module.exports.LIMITS = LIMITS;
