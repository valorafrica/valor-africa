import JsSIP from "jssip";
import { supabase } from "./supabase";

export type CallStatus =
  | "idle"
  | "connecting"
  | "ringing"
  | "active"
  | "ended"
  | "failed";

interface SipCredentials {
  extension: string;
  password: string;
  domain: string;
}

const SIP_WSS_URL = "wss://crm-voip-valorafrica.duckdns.org:8089/ws";

let ua: JsSIP.UA | null = null;
let currentDomain: string | null = null;
let currentSession: any = null;
let remoteAudioEl: HTMLAudioElement | null = null;

// Sonnerie locale (tonalité d'attente), jouée pendant que ça sonne chez l'autre personne
let ringbackCtx: AudioContext | null = null;
let ringbackOsc: OscillatorNode | null = null;
let ringbackTimer: any = null;

function startRingback() {
  if (ringbackCtx) return;
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new Ctx();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.frequency.value = 440;
    osc.connect(gain);
    osc.start();

    // 1,5 seconde de son, puis 3,5 secondes de silence
    const beep = () => {
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.setValueAtTime(0, t + 1.5);
    };
    beep();
    ringbackTimer = setInterval(beep, 5000);

    ringbackCtx = ctx;
    ringbackOsc = osc;
  } catch (e) {
    console.warn("[SIP] Impossible de jouer la sonnerie locale", e);
  }
}

function stopRingback() {
  if (ringbackTimer) {
    clearInterval(ringbackTimer);
    ringbackTimer = null;
  }
  try {
    ringbackOsc?.stop();
  } catch {}
  try {
    ringbackCtx?.close();
  } catch {}
  ringbackOsc = null;
  ringbackCtx = null;
}

async function getSipCredentials(): Promise<SipCredentials> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    throw new Error("Session Supabase introuvable, veuillez vous reconnecter");
  }

  const res = await fetch("/api/sip-credentials", {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Impossible de récupérer les identifiants SIP");
  }

  return res.json();
}

function getRemoteAudioElement(): HTMLAudioElement {
  if (!remoteAudioEl) {
    remoteAudioEl = document.createElement("audio");
    remoteAudioEl.autoplay = true;
    document.body.appendChild(remoteAudioEl);
  }
  return remoteAudioEl;
}

/**
 * Transforme le numéro saisi en numéro international accepté par FreePBX.
 * Pour l'instant la ligne ne couvre que la Côte d'Ivoire (225) et Madagascar (261).
 */
function normalizeNumber(raw: string, marche?: string): string {
  let n = (raw || "").replace(/[^\d]/g, "");
  if (n.startsWith("00")) n = n.slice(2);

  // Déjà au format international avec un indicatif supporté
  if (n.startsWith("225") || n.startsWith("261")) return n;

  const pays = (marche || "").trim().toUpperCase();

  if (pays === "CI") {
    // Format ivoirien : 10 chiffres avec le 0 au début, ex. 0712345678
    if (n.length === 10 && n.startsWith("0")) return "225" + n;
    throw new Error("Numéro ivoirien invalide : il doit avoir 10 chiffres (ex. 07 12 34 56 78)");
  }

  if (pays === "MG") {
    // Format malgache : on retire le 0 du début, ex. 034 12 345 67 -> 261341234567
    if (n.startsWith("0")) n = n.slice(1);
    if (n.length === 9) return "261" + n;
    throw new Error("Numéro malgache invalide (ex. 034 12 345 67)");
  }

  throw new Error(
    "Ce pays n'est pas encore couvert par la ligne téléphonique (Côte d'Ivoire et Madagascar seulement pour l'instant)"
  );
}

export async function ensureRegistered(): Promise<JsSIP.UA> {
  if (ua && ua.isRegistered()) return ua;

  // Ferme l'ancien poste s'il existe, pour ne pas en laisser tourner plusieurs
  if (ua) {
    try {
      ua.stop();
    } catch {}
    ua = null;
  }

  const creds = await getSipCredentials();
  currentDomain = creds.domain;

  const socket = new JsSIP.WebSocketInterface(SIP_WSS_URL);
  const configuration = {
    sockets: [socket],
    uri: `sip:${creds.extension}@${creds.domain}`,
    password: creds.password,
    register: true,
  };

  const newUa = new JsSIP.UA(configuration);
  ua = newUa;
  newUa.start();

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Timeout : le poste SIP ne s'est pas enregistré à temps"));
      }, 10000);

      newUa.on("registered", () => {
        clearTimeout(timeout);
        console.log("[SIP] Poste enregistré");
        resolve();
      });

      newUa.on("registrationFailed", (e: any) => {
        clearTimeout(timeout);
        reject(new Error("Échec de l'enregistrement SIP : " + (e?.cause || "raison inconnue")));
      });
    });
  } catch (err) {
    try {
      newUa.stop();
    } catch {}
    ua = null;
    throw err;
  }

  return newUa;
}

export async function makeCall(
  numberToDial: string,
  callbacks: {
    onStatusChange?: (status: CallStatus) => void;
    onEnded?: (reason: string) => void;
  } = {},
  marche?: string
) {
  // Vérifie le numéro avant toute connexion
  const cleanNumber = normalizeNumber(numberToDial, marche);
  console.log("[SIP] Numéro à appeler :", cleanNumber);

  const agent = await ensureRegistered();
  const audioEl = getRemoteAudioElement();

  const options = {
    mediaConstraints: { audio: true, video: false },
    pcConfig: {
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    },
  };

  callbacks.onStatusChange?.("connecting");

  console.log("[SIP] Envoi de l'appel vers", `sip:${cleanNumber}@${currentDomain}`);
  currentSession = agent.call(`sip:${cleanNumber}@${currentDomain}`, options);

  let finished = false;

  // Sécurité : si rien ne se passe au bout de 30 secondes, on arrête l'appel
  const callTimer = setTimeout(() => {
    if (finished) return;
    finished = true;
    console.warn("[SIP] Aucune réponse après 30 secondes, appel annulé");
    stopRingback();
    try {
      currentSession?.terminate();
    } catch {}
    currentSession = null;
    callbacks.onStatusChange?.("failed");
    callbacks.onEnded?.("timeout");
  }, 30000);

    let audioAttached = false;
  const attachRemoteAudio = (pc: RTCPeerConnection) => {
    if (audioAttached) return;
    audioAttached = true;
    console.log("[SIP] Connexion audio branchée");
    pc.addEventListener("track", (event: RTCTrackEvent) => {
      // Le son de l'autre personne arrive : on coupe la sonnerie locale
      stopRingback();
      audioEl.srcObject = event.streams[0] ?? new MediaStream([event.track]);
      audioEl.play().catch((err) => console.warn("[SIP] Lecture audio bloquée", err));
    });
  };

  // La connexion existe déjà juste après agent.call() : on s'y branche tout de suite
  if (currentSession.connection) {
    attachRemoteAudio(currentSession.connection);
  }
  currentSession.on("peerconnection", (e: any) => attachRemoteAudio(e.peerconnection));

  currentSession.on("sending", () => {
    console.log("[SIP] INVITE envoyé au serveur");
  });

  currentSession.on("progress", () => {
    console.log("[SIP] Ça sonne");
    startRingback();
    callbacks.onStatusChange?.("ringing");
  });

  currentSession.on("confirmed", () => {
    console.log("[SIP] Appel décroché");
    clearTimeout(callTimer);
    stopRingback();
    callbacks.onStatusChange?.("active");
  });

  currentSession.on("ended", (e: any) => {
    console.log("[SIP] Appel terminé :", e?.cause);
    clearTimeout(callTimer);
    stopRingback();
    if (finished) return;
    finished = true;
    callbacks.onStatusChange?.("ended");
    callbacks.onEnded?.(e?.cause || "ended");
    currentSession = null;
  });

  currentSession.on("failed", (e: any) => {
    console.error("[SIP] Appel échoué :", e?.cause, e?.message?.status_code);
    clearTimeout(callTimer);
    stopRingback();
    if (finished) return;
    finished = true;
    callbacks.onStatusChange?.("failed");
    callbacks.onEnded?.(e?.cause || "failed");
    currentSession = null;
  });
}

export function hangUp() {
  stopRingback();
  if (currentSession) {
    currentSession.terminate();
    currentSession = null;
  }
}