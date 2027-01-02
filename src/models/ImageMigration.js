import mongoose from 'mongoose';

// Audit/backup record for Dashboard → Settings → Image Storage → "Migrate old images".
// One row per old image address: where it came from, where it went on the club's Cloudinary
// account, and whether the stored links were replaced. Nothing is deleted from the old
// location; this mapping is how an admin can trace (or undo) every changed link.
const ImageMigrationSchema = new mongoose.Schema(
  {
    oldUrl: { type: String, required: true, unique: true, trim: true },
    newUrl: { type: String, trim: true, default: '' },
    publicId: { type: String, trim: true, default: '' },
    cloudName: { type: String, trim: true, default: '' },
    source: { type: String, trim: true, default: '' }, // cloudinary-old | drive | uploads | local | external | gallery-db
    status: { type: String, enum: ['pending', 'done', 'failed'], default: 'pending', index: true },
    error: { type: String, trim: true, default: '' },
    occurrences: { type: Number, default: 0 }, // places the old address was found at last scan
    locations: { type: [String], default: [] }, // e.g. posts.cover, galleryphotos.src
    attempts: { type: Number, default: 0 },
    lastRunAt: { type: Date },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.models.ImageMigration || mongoose.model('ImageMigration', ImageMigrationSchema);
