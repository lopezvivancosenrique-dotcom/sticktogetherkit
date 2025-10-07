const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

exports.handler = async (event, context) => {
  // Configurar CORS
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, OPTIONS'
  };

  // Manejar preflight request
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers,
      body: ''
    };
  }

  // Solo aceptar GET
  if (event.httpMethod !== 'GET') {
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
        error: 'Configuración del servidor incorrecta'
      })
    };
  }

  try {
    // ID del precio de Stripe
    const priceId = 'price_1RmGe2Iu6qPP0Htur11KivWX';

    // Obtener información del precio desde Stripe
    const price = await stripe.prices.retrieve(priceId);

    // Formatear el precio
    const amount = (price.unit_amount / 100).toFixed(2);
    const currency = price.currency.toUpperCase();

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        amount: amount,
        currency: currency,
        formatted: `${amount}€`
      })
    };
  } catch (error) {
    console.error('Error obteniendo precio de Stripe:', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: error.message || 'Error al obtener el precio'
      })
    };
  }
};
