const ALARM_LIST_REFRESH_MS = 5000;
const ALARM_LIST_LIMIT = 500; // identique à MAX_ROWS côté backend

const alarmForm = document.getElementById("alarm-form");
const alarmVariable = document.getElementById("alarm-variable");
const alarmFrom = document.getElementById("alarm-from");
const alarmTo = document.getElementById("alarm-to");
const alarmMessage = document.getElementById("alarm-message");
const alarmBody = document.getElementById("alarm-body");

let filters = ""; // filtres appliqués (bouton Filtrer), pas la saisie en cours
let loadVersion = 0;

const formatDate = (date) => new Date(date).toLocaleString("fr-FR");
const formatValue = (value, unit) => `${value.toLocaleString("fr-FR")}${unit ? ` ${unit}` : ""}`;

function showAlarmMessage(text, isError = false) {
  alarmMessage.textContent = text;
  alarmMessage.style.color = isError ? "var(--fault)" : "";
}

function renderAlarms(alarms) {
  alarmBody.replaceChildren(
    ...alarms.map((alarm) => {
      const row = document.createElement("tr");
      row.classList.toggle("alarm-active", !alarm.ended_at);
      row.classList.toggle("alarm-unacknowledged", !alarm.acknowledged_at);

      [
        alarm.variable_name,
        `${alarm.kind === "max" ? "Max" : "Min"} ${formatValue(alarm.limit_value, alarm.unit)}`,
        formatValue(alarm.worst_value, alarm.unit),
        formatDate(alarm.started_at),
        alarm.ended_at ? formatDate(alarm.ended_at) : "En cours",
      ].forEach((text) => {
        row.insertCell().textContent = text;
      });

      const cell = row.insertCell();
      if (alarm.acknowledged_at) {
        // Le compte peut avoir été supprimé depuis
        cell.textContent = `par ${alarm.acknowledged_by_name || "compte supprimé"} le ${formatDate(alarm.acknowledged_at)}`;
      } else {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Acquitter";
        button.setAttribute("aria-label", `Acquitter l'alarme de ${alarm.variable_name}`);
        button.addEventListener("click", () => acknowledgeAlarm(alarm.id, button));
        cell.append(button);
      }
      return row;
    }),
  );
}

async function loadAlarms() {
  const version = ++loadVersion;
  try {
    const alarms = await apiRequest(`/alarms?${filters}`);
    if (version !== loadVersion) return; // une demande plus récente est partie
    renderAlarms(alarms);
    if (alarms.length === 0) showAlarmMessage(filters ? "Aucune alarme pour ces filtres." : "Aucune alarme enregistrée.");
    else if (alarms.length === ALARM_LIST_LIMIT) showAlarmMessage(`Seules ${ALARM_LIST_LIMIT} alarmes sont affichées : filtrez par variable ou par date.`);
    else showAlarmMessage(`${alarms.length} alarme${alarms.length > 1 ? "s" : ""}`);
  } catch (error) {
    if (version === loadVersion) showAlarmMessage(error.message, true);
  }
}

async function acknowledgeAlarm(id, button) {
  button.disabled = true;
  let failure = null;
  try {
    await apiRequest(`/alarms/${id}/acknowledge`, { method: "POST" });
  } catch (error) {
    failure = error.message;
  }
  await loadAlarms();
  window.refreshAlarmBadge();
  if (failure) showAlarmMessage(failure, true);
}

alarmForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const params = new URLSearchParams();
  if (alarmVariable.value) params.set("variableId", alarmVariable.value);
  if (alarmFrom.value) params.set("from", new Date(alarmFrom.value).toISOString());
  // Le champ est à la minute près : inclure toute la minute de fin
  if (alarmTo.value) params.set("to", new Date(new Date(alarmTo.value).getTime() + 59999).toISOString());

  if (alarmFrom.value && alarmTo.value && alarmFrom.value > alarmTo.value) {
    return showAlarmMessage("La date de début doit précéder la date de fin", true);
  }
  filters = params.toString();
  loadAlarms();
});

alarmForm.addEventListener("reset", () => {
  filters = "";
  loadAlarms();
});

apiRequest("/variables")
  .then((variables) => variables.forEach((v) => alarmVariable.add(new Option(`${v.name} — ${v.plc_name}`, v.id))))
  .catch((error) => showAlarmMessage(`Variables indisponibles : ${error.message}`, true));

loadAlarms();
setInterval(() => {
  // Ne pas retirer un bouton que l'utilisateur est en train d'utiliser au clavier
  if (!alarmBody.contains(document.activeElement)) loadAlarms();
}, ALARM_LIST_REFRESH_MS);
