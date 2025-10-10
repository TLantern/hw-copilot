import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifyAuthToken } from "@/lib/users";

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    if (!token) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const auth = verifyAuthToken(token);
    if (!auth) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const secret = process.env.STRIPE_SECRET_KEY;
    const priceId = process.env.STRIPE_PRICE_ID;
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
    if (!secret || !priceId) {
      return NextResponse.json({ error: 'Stripe not configured' }, { status: 500 });
    }

    const form = new URLSearchParams();
    form.append('mode', 'subscription');
    form.append('success_url', `${baseUrl}/api/payments/confirm?session_id={CHECKOUT_SESSION_ID}`);
    form.append('cancel_url', `${baseUrl}/dashboard?upgradeCanceled=1`);
    form.append('line_items[0][price]', priceId);
    form.append('line_items[0][quantity]', '1');
    form.append('metadata[userId]', auth.userId);

    const resp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${secret}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: form.toString()
    });

    if (!resp.ok) {
      const text = await resp.text();
      return NextResponse.json({ error: `Stripe error: ${resp.status} ${text}` }, { status: 500 });
    }

    const session = await resp.json();
    return NextResponse.json({ url: session.url });
  } catch (e) {
    return NextResponse.json({ error: 'Checkout error' }, { status: 500 });
  }
}


