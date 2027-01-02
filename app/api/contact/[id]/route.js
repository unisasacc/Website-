import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/db';
import ContactMessage, { CONTACT_STATUSES } from '@/models/ContactMessage';
import { route } from '@/server/http';
import { recordActivity } from '@/server/services/audit.service';

function invalidId() {
  return NextResponse.json({ success: false, message: 'Invalid message id.' }, { status: 400 });
}

function notFound() {
  return NextResponse.json({ success: false, message: 'Message not found.' }, { status: 404 });
}

// Dashboard: change status — messages.edit permission
async function updateMessage({ req, params, session }) {
  const { id } = params;
  if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();
  try {
    const { status } = await req.json();
    if (!CONTACT_STATUSES.includes(status)) {
      return NextResponse.json({ success: false, message: 'Invalid status.' }, { status: 400 });
    }
    await connectDB();
    const updated = await ContactMessage.findByIdAndUpdate(id, { status }, { returnDocument: 'after' }).lean();
    if (!updated) return notFound();
    await recordActivity(req, { session, action: 'update', entity: 'Contact message', entityId: id, summary: `Marked the message from “${updated.fullName}” as ${status}` });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error('Contact PATCH error:', error);
    return NextResponse.json({ success: false, message: 'Server error' }, { status: 500 });
  }
}

// Dashboard: delete — messages.delete permission
async function deleteMessage({ params }) {
  const { id } = params;
  if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();
  try {
    await connectDB();
    const deleted = await ContactMessage.findByIdAndDelete(id);
    if (!deleted) return notFound();
    await recordActivity(req, { session, action: 'delete', entity: 'Contact message', entityId: id, summary: `Deleted the message from “${deleted.fullName}”` });
    return NextResponse.json({ success: true, message: 'Message deleted.' });
  } catch (error) {
    console.error('Contact DELETE error:', error);
    return NextResponse.json({ success: false, message: 'Server error' }, { status: 500 });
  }
}

export const PATCH = route(updateMessage, { permission: 'messages.edit' });
export const DELETE = route(deleteMessage, { permission: 'messages.delete' });
