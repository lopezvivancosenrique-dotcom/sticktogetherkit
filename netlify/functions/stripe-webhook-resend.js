const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { Resend } = require('resend');

// Configurar Resend
const resend = new Resend(process.env.RESEND_API_KEY);

exports.handler = async (event, context) => {
  // Verificar que las variables de entorno necesarias existan
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    console.error('Faltan variables de entorno:', {
      hasStripeKey: !!process.env.STRIPE_SECRET_KEY,
      hasWebhookSecret: !!process.env.STRIPE_WEBHOOK_SECRET,
      hasResendKey: !!process.env.RESEND_API_KEY,
      hasWarehouseEmail: !!process.env.WAREHOUSE_EMAIL
    });
    return {
      statusCode: 500,
      body: JSON.stringify({ 
        error: 'Configuración del servidor incompleta. Faltan variables de entorno.' 
      })
    };
  }

  const sig = event.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let stripeEvent;

  try {
    // Verificar la firma del webhook
    stripeEvent = stripe.webhooks.constructEvent(
      event.body,
      sig,
      webhookSecret
    );
  } catch (err) {
    console.error('Error verificando webhook:', err.message);
    return {
      statusCode: 400,
      body: JSON.stringify({ error: `Webhook Error: ${err.message}` })
    };
  }

  // Manejar el evento
  if (stripeEvent.type === 'checkout.session.completed') {
    const session = stripeEvent.data.object;

    try {
      // Obtener información completa de la sesión
      const sessionWithLineItems = await stripe.checkout.sessions.retrieve(
        session.id,
        {
          expand: ['line_items', 'customer_details', 'custom_fields']
        }
      );

      // Extraer información del cliente
      const customerEmail = sessionWithLineItems.customer_details.email;
      const customerName = sessionWithLineItems.customer_details.name;
      const shippingAddress = sessionWithLineItems.collected_information?.shipping_details?.address || sessionWithLineItems.customer_details.address;
      const items = sessionWithLineItems.line_items.data;
      
      // Obtener la nota del campo personalizado
      const customerNote = sessionWithLineItems.custom_fields?.find(
        field => field.key === 'nota_del_pedido'
      )?.text?.value || '';

      // Formatear la dirección
      const formatAddress = (addr) => {
        if (!addr) return 'No proporcionada';
        return `
          ${addr.line1}${addr.line2 ? ', ' + addr.line2 : ''}<br>
          ${addr.city}, ${addr.state || ''} ${addr.postal_code}<br>
          ${addr.country}
        `;
      };

      // Formatear items para el email
      const formatItems = (items) => {
        return items.map(item => 
          `<li>${item.description} - Cantidad: ${item.quantity} - ${(item.amount_total/100).toFixed(2)} €</li>`
        ).join('');
      };

      // Email para el cliente
      const { data: customerEmailData, error: customerError } = await resend.emails.send({
        from: 'Stick Together <pedidos@sticktogetherkit.com>',
        to: customerEmail,
        subject: '¡Gracias por tu compra! - Stick Together Kit',
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="UTF-8">
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
              .container { max-width: 600px; margin: 0 auto; padding: 20px; }
              .header { background-color: #FFB6C1; color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0; }
              .content { background-color: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
              .order-details { background-color: white; padding: 20px; margin: 20px 0; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
              .footer { text-align: center; margin-top: 30px; color: #666; font-size: 14px; }
              h2 { color: #8B6F47; }
              .total { font-size: 20px; font-weight: bold; color: #86C232; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h1 style="margin: 0;">¡Gracias por tu compra, ${customerName}!</h1>
              </div>
              
              <div class="content">
                <p>Hemos recibido tu pedido correctamente y estamos emocionados de que pronto podrás disfrutar de tu Stick Together Kit.</p>
                
                <div class="order-details">
                  <h2>Resumen del pedido:</h2>
                  <ul>
                    ${formatItems(items)}
                  </ul>
                  
                  <p class="total">Total pagado: ${(session.amount_total/100).toFixed(2)} €</p>
                  
                  ${customerNote ? `<p><strong>Tu nota:</strong> ${customerNote}</p>` : ''}
                  
                  <h3>Dirección de envío:</h3>
                  <p>${formatAddress(shippingAddress)}</p>
                  
                  <p><strong>Método de envío:</strong> Envío Gratis (5-7 días laborables)</p>
                </div>
                
                <p>Te enviaremos otro email cuando tu pedido haya sido enviado con el número de seguimiento.</p>
                
                <p>Si tienes alguna pregunta, no dudes en contactarnos respondiendo a este email.</p>
                
                <div class="footer">
                  <p>¡Gracias por confiar en nosotros!<br>
                  El equipo de Stick Together</p>
                  <p>ID del pedido: ${session.id}</p>
                </div>
              </div>
            </div>
          </body>
          </html>
        `
      });

      if (customerError) {
        console.error('Error enviando email al cliente:', customerError);
      } else {
        console.log('Email enviado al cliente:', customerEmailData.id);
      }

      // Email para el encargado de paquetería
      const { data: warehouseEmailData, error: warehouseError } = await resend.emails.send({
        from: 'Sistema Pedidos <sistema@sticktogetherkit.com>',
        to: process.env.WAREHOUSE_EMAIL,
        subject: `🎁 Nuevo pedido - ${customerName}`,
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="UTF-8">
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
              .container { max-width: 600px; margin: 0 auto; padding: 20px; }
              .header { background-color: #8B6F47; color: white; padding: 20px; text-align: center; }
              .content { background-color: #f9f9f9; padding: 20px; }
              .section { background-color: white; padding: 15px; margin: 10px 0; border-radius: 5px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
              .highlight { background-color: #FFB6C1; padding: 10px; border-radius: 5px; margin: 10px 0; }
              code { background-color: #f0f0f0; padding: 2px 5px; border-radius: 3px; font-family: monospace; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h1 style="margin: 0;">📦 Nuevo Pedido Recibido</h1>
              </div>
              
              <div class="content">
                <div class="section">
                  <h2>👤 Información del cliente:</h2>
                  <p><strong>Nombre:</strong> ${customerName}</p>
                  <p><strong>Email:</strong> ${customerEmail}</p>
                </div>
                
                <div class="section">
                  <h2>📍 Dirección de envío:</h2>
                  <p>${formatAddress(shippingAddress)}</p>
                </div>
                
                <div class="section">
                  <h2>📦 Productos a enviar:</h2>
                  <ul>
                    ${items.map(item => 
                      `<li><strong>${item.description}</strong> - Cantidad: ${item.quantity}</li>`
                    ).join('')}
                  </ul>
                </div>
                
                ${customerNote ? `
                <div class="highlight">
                  <h3>💬 Nota del cliente:</h3>
                  <p>${customerNote}</p>
                </div>
                ` : ''}
                
                <div class="section">
                  <p><strong>💰 Total cobrado:</strong> ${(session.amount_total/100).toFixed(2)} €</p>
                  <p><strong>🚚 Tipo de envío:</strong> Estándar (Envío Gratis)</p>
                </div>
                
                <div class="section" style="background-color: #f0f0f0;">
                  <h3>🔍 Información técnica:</h3>
                  <p><strong>ID de la sesión:</strong> <code>${session.id}</code></p>
                  <p><strong>ID del pago:</strong> <code>${session.payment_intent}</code></p>
                  <p><strong>Fecha:</strong> ${new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}</p>
                </div>
              </div>
            </div>
          </body>
          </html>
        `
      });

      if (warehouseError) {
        console.error('Error enviando email al warehouse:', warehouseError);
      } else {
        console.log('Email enviado al warehouse:', warehouseEmailData.id);
      }

      console.log('Webhook procesado correctamente para la sesión:', session.id);
      
      return {
        statusCode: 200,
        body: JSON.stringify({ 
          received: true,
          customer_email_sent: !customerError,
          warehouse_email_sent: !warehouseError
        })
      };
      
    } catch (error) {
      console.error('Error procesando el pago:', error);
      return {
        statusCode: 500,
        body: JSON.stringify({ error: 'Error procesando el pago: ' + error.message })
      };
    }
  }

  // Si no es el evento que esperamos, responder con éxito de todas formas
  return {
    statusCode: 200,
    body: JSON.stringify({ received: true })
  };
};
