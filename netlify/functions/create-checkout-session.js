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

  // Verificar que las variables de entorno existan
  if (!process.env.STRIPE_SECRET_KEY) {
    console.error('STRIPE_SECRET_KEY no está configurada');
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ 
        error: 'Configuración del servidor incorrecta. Por favor, contacta al administrador.' 
      })
    };
  }

  // Inicializar Stripe con la clave secreta
  const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

  try {
    const { priceId } = JSON.parse(event.body);

    // Validar que se recibió un priceId
    if (!priceId) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Price ID es requerido' })
      };
    }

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
      success_url: `${process.env.URL || 'https://sticktogetherkit.com'}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.URL || 'https://sticktogetherkit.com'}/`,
      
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
      
      // Permitir códigos promocionales
      allow_promotion_codes: true,
      
      // Configurar información de envío
      shipping_options: [
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            fixed_amount: {
              amount: 0,
              currency: 'eur',
            },
            display_name: 'Envío Gratis',
            delivery_estimate: {
              minimum: {
                unit: 'business_day',
                value: 5,
              },
              maximum: {
                unit: 'business_day',
                value: 7,
              },
            },
          },
        },
      ],
      
      // Metadata para información interna
      metadata: {
        tipo_envio: 'estandar',
        producto: 'stick_together_kit'
      }
    });

    console.log('Sesión creada:', session.id);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ sessionId: session.id })
    };
  } catch (error) {
    console.error('Error creando sesión de Stripe:', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ 
        error: error.message || 'Error al procesar el pago' 
      })
    };
  }
};
