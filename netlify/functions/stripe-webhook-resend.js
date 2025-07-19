const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { Resend } = require('resend');

// Configurar Resend
const resend = new Resend(process.env.RESEND_API_KEY);

exports.handler = async (event, context) => {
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

      const customerEmail = sessionWithLineItems.customer_details.email;
      const customerName = sessionWithLineItems.customer_details.name;
      const shippingAddress = sessionWithLineItems.shipping_details?.address;
      const items = sessionWithLineItems.line_items.data;
      
      // Obtener la nota del campo personalizado
      const customerNote = sessionWithLineItems.custom_fields?.find(
        field => field.key === 'nota_del_pedido'
      )?.text?.value || '';

      // Email para el cliente
      const { data: customerEmailData, error: customerError } = await resend.emails.send({
        from: 'Mi Tienda <noreply@sticktogetherkit.com>', // Cambia tudominio.com
        to: customerEmail,
        subject: '¡Gracias por tu compra!',
        html: `
          <h2>¡Hola ${customerName}!</h2>
          <p>Gracias por tu compra. Hemos recibido tu pedido correctamente.</p>
          
          <h3>Resumen del pedido:</h3>
          <ul>
            ${items.map(item => `<li>${item.description} - Cantidad: ${item.quantity} - ${item.amount_total/100} ${item.currency.toUpperCase()}</li>`).join('')}
          </ul>
          
          <p><strong>Total pagado:</strong> ${session.amount_total/100} ${session.currency.toUpperCase()}</p>
          
          ${customerNote ? `<p><strong>Nota del cliente:</strong> ${customerNote}</p>` : ''}
          
          <p><strong>Envío:</strong> Estándar (5-7 días laborables)</p>
          
          <p>Te enviaremos otro email cuando tu pedido haya sido enviado.</p>
          
          <p>Saludos,<br>El equipo de Mi Tienda</p>
        `
      });

      // Email para el encargado de paquetería
      const { data: warehouseEmailData, error: warehouseError } = await resend.emails.send({
        from: 'Sistema <noreply@sticktogetherkit.com>', // Cambia tudominio.com
        to: process.env.WAREHOUSE_EMAIL,
        subject: `Nuevo pedido - ${session.id}`,
        html: `
          <h2>Nuevo pedido recibido</h2>
          
          <h3>Información del cliente:</h3>
          <p><strong>Nombre:</strong> ${customerName}</p>
          <p><strong>Email:</strong> ${customerEmail}</p>
          
          <h3>Dirección de envío:</h3>
          <p>
            ${shippingAddress?.line1}<br>
            ${shippingAddress?.line2 ? shippingAddress.line2 + '<br>' : ''}
            ${shippingAddress?.city}, ${shippingAddress?.state} ${shippingAddress?.postal_code}<br>
            ${shippingAddress?.country}
          </p>
          
          <h3>Productos:</h3>
          <ul>
            ${items.map(item => `<li>${item.description} - Cantidad: ${item.quantity}</li>`).join('')}
          </ul>
          
          <p><strong>Total:</strong> ${session.amount_total/100} ${session.currency.toUpperCase()}</p>
          
          ${customerNote ? `<h3>Nota del cliente:</h3><p>${customerNote}</p>` : ''}
          
          <p><strong>Tipo de envío:</strong> Estándar</p>
          
          <p><strong>ID de la sesión:</strong> ${session.id}</p>
          <p><strong>ID del pago:</strong> ${session.payment_intent}</p>
        `
      });

      console.log('Emails enviados correctamente');
    } catch (error) {
      console.error('Error procesando el pago:', error);
      return {
        statusCode: 500,
        body: JSON.stringify({ error: 'Error procesando el pago' })
      };
    }
  }

  return {
    statusCode: 200,
    body: JSON.stringify({ received: true })
  };
};
