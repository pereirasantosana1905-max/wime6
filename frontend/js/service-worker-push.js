self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : { title: "Wime", body: "Nova atualização na sua partida!" };

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: "wime-notification"
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow("/html/tela-principal-partidas.html"));
});