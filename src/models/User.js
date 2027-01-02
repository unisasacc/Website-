import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

// admin   = full access, always (manage everything, incl. Roles & Permissions)
// faculty = teachers; dashboard access limited by Dashboard → Roles & Permissions
// student = current students (StudentProfile)
// alumni  = graduates (AlumniProfile, listed in the Alumni directory once approved)
// Admin and faculty share the AdminProfile shape (designation, department, …).
export const ROLES = ['admin', 'faculty', 'student', 'alumni'];
// pending = signed up (register page or Join form) and waiting for an admin to approve the account
export const USER_STATUSES = ['active', 'pending', 'suspended'];
export const MIN_PASSWORD_LENGTH = 8;

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 120 },
    email: { type: String, required: [true, 'Email is required'], unique: true, lowercase: true, trim: true, maxlength: 160 },
    // bcrypt hash — set the plain password and the pre-save hook hashes it. Excluded from queries unless asked for.
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'student', index: true },
    status: { type: String, enum: USER_STATUSES, default: 'active' },
    phone: { type: String, trim: true, default: '', maxlength: 30 },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

UserSchema.pre('save', async function hashPassword() {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 12);
});

UserSchema.methods.checkPassword = function checkPassword(plain) {
  return bcrypt.compare(String(plain), this.password);
};

UserSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.password;
    return ret;
  },
});

export default mongoose.models.User || mongoose.model('User', UserSchema);
