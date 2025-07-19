const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

exports.handler = async (event, context) => {
  // Configurar CORS
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  };

  // Manejar preflight request
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers,
      body: ''
    };
  }

  // Solo aceptar POST
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Método no permitido' })
    };
  }

  try {
    const { priceId } = JSON.parse(event.body);

    // Crear sesión de Stripe Checkout
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'], // Esto incluye automáticamente Apple Pay y Google Pay
      line_items: [
        {
          price: priceId,
          quantity: 1,
          adjustable_quantity: {
            enabled: true,
            minimum: 1,
            maximum: 99,
          },
        },
      ],
      mode: 'payment',
      success_url: `${process.env.URL}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.URL}/`,
      
      // Información del cliente
      billing_address_collection: 'required',
      shipping_address_collection: {
        allowed_countries: ['ES', 'FR', 'DE', 'IT', 'GB', 'PT', 'US'], // Ajusta según donde envíes
      },
      
      // Campo personalizado para la nota
      custom_fields: [
        {
          key: 'nota_del_pedido',
          label: {
            type: 'custom',
            custom: 'Nota adicional (opcional)'
          },
          type: 'text',
          optional: true,
        }
      ],
      
      // Configuración adicional
      locale: 'es', // Español
      
      // Metadata para información interna
      metadata: {
        tipo_envio: 'estandar' // Solo tenemos un tipo de envío
      }
    });

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ sessionId: session.id })
    };
  } catch (error) {
    console.error('Error:', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: error.message })
    };
  }
};
