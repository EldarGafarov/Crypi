import { connectToDatabase } from '@/lib/mongodb';

// The user lands here by clicking the link in their email, so every outcome redirects
// to the /verify-email page (never a raw JSON response in the browser).
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();

  const { token } = req.query;
  if (!token || typeof token !== 'string') return res.redirect(302, '/verify-email?error=invalid');

  const { db } = await connectToDatabase();

  const user = await db.collection('users').findOne({ verificationToken: token });

  // Unknown token: already used, or replaced by a newer link
  if (!user) return res.redirect(302, '/verify-email?error=invalid');

  if (new Date() > new Date(user.verificationTokenExpiry)) {
    return res.redirect(302, '/verify-email?error=expired');
  }

  // Mark the user as verified and clear the token
  await db.collection('users').updateOne(
    { _id: user._id },
    {
      $set:   { emailVerified: true },
      $unset: { verificationToken: '', verificationTokenExpiry: '' },
    }
  );

  // Redirect to the verify-email page with a success flag
  res.redirect(302, '/verify-email?success=1');
}
