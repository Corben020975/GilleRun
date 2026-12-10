import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { Capacitor } from "@capacitor/core";
import { useRef, useState } from "react";
import { generateSession, type SessionPhoto } from "../lib/claude";
import { COACH_PRESETS, parseCoachPayload } from "../lib/parseSession";
import type { LibraryItem } from "../lib/notion";
import { getSettings, libraryConfigured } from "../lib/settings";
import { LibraryPicker } from "./LibraryPicker";
import type { Session } from "../types/session";

const IDEAS = [
  "Kettlebell 30 min, force + cardio",
  "EMOM 20 min kettlebell",
  "Gilet lesté 25 min, poids du corps",
  "Séance courte 15 min, je suis fatigué",
  "AMRAP 12 min + gainage",
];

/** Nouvelle séance : générée par Claude, collée depuis Coach 51, ou modèle */
export function ImportPanel({
  onBack,
  onImported,
  onSettings,
}: {
  onBack: () => void;
  onImported: (session: Session) => void;
  onSettings: () => void;
}) {
  const hasKey = Boolean(getSettings().claudeKey.trim());
  const [request, setRequest] = useState("");
  const [generating, setGenerating] = useState(false);
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const hasLibrary = libraryConfigured();
  const [photo, setPhoto] = useState<SessionPhoto | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  /** Photo d'une séance (capture Facebook…) : appareil photo ou galerie sur téléphone, fichier sur le web */
  async function addPhoto() {
    if (!Capacitor.isNativePlatform()) {
      fileInput.current?.click();
      return;
    }
    try {
      const p = await Camera.getPhoto({
        source: CameraSource.Prompt,
        resultType: CameraResultType.Base64,
        quality: 85,
        width: 1600,
        promptLabelHeader: "Photo de la séance",
        promptLabelPhoto: "Choisir une capture",
        promptLabelPicture: "Prendre une photo",
        promptLabelCancel: "Annuler",
      });
      if (p.base64String)
        setPhoto({ base64: p.base64String, mediaType: mediaTypeOf(p.format) });
    } catch {
      // annulé
    }
  }

  function onFile(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      setPhoto({
        base64: url.slice(url.indexOf(",") + 1),
        mediaType: mediaTypeOf(file.type.split("/")[1]),
      });
    };
    reader.readAsDataURL(file);
  }

  /** Entraînement choisi dans la Training base → Claude le transforme en séance */
  async function pick(item: LibraryItem) {
    setBusyId(item.id);
    setError(null);
    try {
      onImported(
        await generateSession(
          "Retranscris cette séance pour aujourd’hui.",
          item,
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Transformation impossible.");
    } finally {
      setBusyId(null);
    }
  }

  async function generate() {
    setGenerating(true);
    setError(null);
    try {
      onImported(
        await generateSession(
          request.trim() || "Retranscris la séance de la photo.",
          undefined,
          photo ?? undefined,
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Génération impossible.");
    } finally {
      setGenerating(false);
    }
  }

  function importJson() {
    try {
      onImported(parseCoachPayload(raw));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Texte non reconnu.");
    }
  }

  async function pasteClipboard() {
    try {
      setRaw(await navigator.clipboard.readText());
      setError(null);
    } catch {
      setError("Presse-papiers inaccessible — colle manuellement.");
    }
  }

  return (
    <div>
      <div className="player-header" style={{ marginBottom: 18 }}>
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          ← Séances
        </button>
      </div>
      <h1 className="screen-title">Nouvelle séance</h1>

      <p className="section-label">Générer avec Claude</p>
      <div className="panel">
        {hasKey ? (
          <>
            <textarea
              rows={3}
              value={request}
              onChange={(e) => setRequest(e.target.value)}
              placeholder={
                photo
                  ? "Optionnel : adapte-la (ex. : pas de saut, 20 min max)"
                  : "Ex. : 30 min kettlebell, j’ai mal à l’épaule gauche, pas de saut"
              }
              aria-label="Séance souhaitée"
            />
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {photo ? (
              <div className="coach-photo" style={{ margin: "10px 0" }}>
                <img
                  src={`data:${photo.mediaType};base64,${photo.base64}`}
                  alt="Séance en photo"
                />
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setPhoto(null)}
                >
                  Retirer la photo
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-block"
                style={{ margin: "10px 0" }}
                onClick={() => void addPhoto()}
              >
                Ajouter une photo de séance
              </button>
            )}
            {!photo && (
              <div className="chips">
                {IDEAS.map((i) => (
                  <button
                    key={i}
                    type="button"
                    className="chip"
                    onClick={() => setRequest(i)}
                  >
                    {i}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              className="btn btn-primary btn-block btn-xl"
              disabled={generating || (!request.trim() && !photo)}
              onClick={() => void generate()}
            >
              {generating
                ? "Claude prépare ta séance…"
                : photo
                  ? "Créer la séance depuis la photo"
                  : "Générer la séance"}
            </button>
            {generating && <p className="hint">Ça prend 20 à 60 secondes.</p>}
          </>
        ) : (
          <>
            <p className="hint" style={{ marginTop: 0 }}>
              Ajoute ta clé API Claude pour générer une séance sur mesure en une
              phrase.
            </p>
            <button
              type="button"
              className="btn btn-block"
              onClick={onSettings}
            >
              Ouvrir les réglages
            </button>
          </>
        )}
      </div>
      {error && <p className="error-text">{error}</p>}

      <p className="section-label">Ma Training base</p>
      {!hasLibrary || !hasKey ? (
        <div className="panel">
          <p className="hint" style={{ marginTop: 0 }}>
            Ajoute ton jeton Notion, le lien de ta Training base et ta clé
            Claude dans les réglages.
          </p>
          <button type="button" className="btn btn-block" onClick={onSettings}>
            Ouvrir les réglages
          </button>
        </div>
      ) : showLibrary ? (
        <LibraryPicker onPick={(i) => void pick(i)} busyId={busyId} />
      ) : (
        <button
          type="button"
          className="btn btn-block btn-xl"
          onClick={() => setShowLibrary(true)}
        >
          Choisir dans ma Training base
        </button>
      )}

      <p className="section-label">Modèles prêts</p>
      <div className="session-list" style={{ marginBottom: 16 }}>
        {COACH_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            className="session-card"
            onClick={() => onImported(parseCoachPayload(p.json))}
          >
            <div className="session-card-top">
              <h3>{p.label}</h3>
            </div>
            <div className="session-meta">
              <span>{p.blurb}</span>
            </div>
          </button>
        ))}
      </div>

      <details className="panel">
        <summary>Coller une séance de Coach 51</summary>
        <textarea
          value={raw}
          placeholder="Colle ici le bloc envoyé par Coach 51…"
          onChange={(e) => {
            setRaw(e.target.value);
            setError(null);
          }}
          spellCheck={false}
          aria-label="Séance Coach 51"
        />
        <div className="actions-row" style={{ marginBottom: 0 }}>
          <button
            type="button"
            className="btn"
            onClick={() => void pasteClipboard()}
          >
            Coller
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={importJson}
            disabled={!raw.trim()}
          >
            Ajouter
          </button>
        </div>
      </details>
    </div>
  );
}

function mediaTypeOf(format: string | undefined): SessionPhoto["mediaType"] {
  if (format === "png") return "image/png";
  if (format === "webp") return "image/webp";
  if (format === "gif") return "image/gif";
  return "image/jpeg";
}
