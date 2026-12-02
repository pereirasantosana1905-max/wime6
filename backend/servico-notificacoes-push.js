const webpush = require("web-push");

const vapidKeys =
  process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
    ? { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY }
    : webpush.generateVAPIDKeys();

webpush.setVapidDetails("mailto:contato@wime.app", vapidKeys.publicKey, vapidKeys.privateKey);

async function notifyMatchParticipants(pool, matchId, payload, excludeUserId = null) {
  try {
    const [rows] = await pool.execute(
      `SELECT ps.ID_SUBSCRIPTION, ps.SUBSCRIPTION_JSON, u.NOTIFICACOES
       FROM PUSH_SUBSCRIPTION ps
       JOIN PARTICIPA p ON p.ID_USUARIO = ps.ID_USUARIO
       JOIN USUARIO u ON u.ID_USUARIO = ps.ID_USUARIO
       WHERE p.ID_PARTIDA = ? AND (? IS NULL OR ps.ID_USUARIO != ?)`,
      [matchId, excludeUserId, excludeUserId]
    );

    for (const row of rows) {
      if (row.NOTIFICACOES === "desativadas") continue;
      try {
        const sub = JSON.parse(row.SUBSCRIPTION_JSON);
        await webpush.sendNotification(sub, JSON.stringify(payload));
      } catch {
        await pool.execute("DELETE FROM PUSH_SUBSCRIPTION WHERE ID_SUBSCRIPTION = ?", [row.ID_SUBSCRIPTION]);
      }
    }
  } catch (err) {
    console.warn("Aviso ao enviar notificações push:", err.message);
  }
}

function startOneHourReminderJob(pool) {
  const notifiedMatches = new Set();

  setInterval(async () => {
    try {
      const now = new Date();
      const todayStr = now.toISOString().split("T")[0];
      const [matches] = await pool.execute(
        `SELECT p.*, l.NOME AS LOCAL_NOME
         FROM PARTIDA p
         JOIN LOCAL l ON l.ID_LOCAL = p.ID_LOCAL
         WHERE p.STATUS = 'ativa' AND p.DATA_PARTIDA = ?`,
        [todayStr]
      );

      for (const m of matches) {
        if (notifiedMatches.has(m.ID_PARTIDA)) continue;
        if (!/^\d{1,2}:\d{2}/.test(String(m.HORARIO || ""))) continue; // horário "A definir"
        const [hours, minutes] = String(m.HORARIO).split(":").map(Number);
        const matchDate = new Date(now);
        matchDate.setHours(hours, minutes, 0, 0);

        const diffMinutes = Math.round((matchDate - now) / 60000);
        if (diffMinutes >= 55 && diffMinutes <= 65) {
          notifiedMatches.add(m.ID_PARTIDA);
          await notifyMatchParticipants(pool, m.ID_PARTIDA, {
            title: "⏰ Falta 1 hora para o jogo!",
            body: `Prepare-se: "${m.TITULO}" começa às ${m.HORARIO} em ${m.LOCAL_NOME}.`
          });
        }
      }
    } catch (err) {
      console.error("Erro no agendador de lembretes:", err.message);
    }
  }, 60 * 1000);
}

module.exports = { vapidKeys, notifyMatchParticipants, startOneHourReminderJob };
