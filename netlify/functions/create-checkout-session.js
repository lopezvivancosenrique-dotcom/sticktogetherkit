const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

exports.handler = async (event, context) => {
  // Solo permitir POST
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ error: 'Method Not Allowed' })
    };
  }

  // Habilitar CORS
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json',
  };

  try {
    const { priceId } = JSON.parse(event.body);

    // Crear la sesión de Stripe Checkout
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      mode: 'payment',
      // SOLO ESTAS DOS LÍNEAS SON NUEVAS:
      success_url: 'https://sticktogetherkit.com/success.html?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://sticktogetherkit.com/cancel.html',
      // Configuración que ya tenías antes:
      shipping_address_collection: {
        allowed_countries: ['ES'],
      },
      custom_fields: [
        {
          key: 'nota_del_pedido',
          label: {
            type: 'custom',
            custom: 'Nota para el pedido (opcional)',
          },
          type: 'text',
          optional: true,
        },
      ],
    });

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        sessionId: session.id,
      }),
    };

  } catch (error) {
    console.error('Error creating checkout session:', error);
    
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: error.message,
      }),
    };
  }
};
