
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'

import { stripe } from '@/lib/stripe'

export async function POST(): Promise<NextResponse> {
  try {
    const headersList = await headers()
    const origin = headersList.get('origin')

    if (!origin) {
      return NextResponse.json(
        { error: 'Origin header is missing' },
        { status: 400 }
      )
    }

    const session = await stripe.checkout.sessions.create({
      line_items: [
        {
          // Replace with your actual Stripe Price ID
          price: '{{PRICE_ID}}',
          quantity: 1,
        },
      ],
      mode: 'subscription',
      success_url: `${origin}/success?session_id={CHECKOUT_SESSION_ID}`,
      // Replace with your actual integration identifier
      integration_identifier: '{{INTEGRATION_ID}}',
    })

    if (!session.url) {
      return NextResponse.json(
        { error: 'Unable to create checkout session' },
        { status: 500 }
      )
    }

    return NextResponse.redirect(session.url, 303)
  } catch (err: unknown) {
    const errorMessage =
      err instanceof Error ? err.message : 'An unexpected error occurred'

    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    )
  }
}
