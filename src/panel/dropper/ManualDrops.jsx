import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { AdminError, AdminNotice } from "../adminActions";
import { AdminInitialContent } from "../AdminLoading";
import ConfirmAction from "../ConfirmAction";
import dropperApi from "./dropperApi";

const bucket = "manual-drop-photos";
const newStep = () => ({ key: crypto.randomUUID(), text: "", photo: null, file: null });
const newChain = () => ({ id: crypto.randomUUID(), name: "", creator_id: "", enabled: true, revision: 0, send_time: ":", steps: [newStep()] });

export default function ManualDrops({ revision }) {
  const [data, setData] = useState(null);
  const [creators, setCreators] = useState(null);
  const [sendTarget, setSendTarget] = useState(null);
  const sending = useRef(false);
  const dialog = useRef(null);
  const [draft, setDraft] = useState(null);
  const editing = draft !== null;
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let controller;
    function load() {
      if (controller) return;
      const request = new AbortController();
      controller = request;
      dropperApi("/manual-drops", "GET", undefined, request.signal).then((schedule) => {
        if (!request.signal.aborted) setData(schedule);
      }).catch((failure) => {
        if (!request.signal.aborted) setError(failure.message);
      }).finally(() => { controller = null; });
    }
    load();
    const timer = window.setInterval(() => { if (!document.hidden) load(); }, 30_000);
    return () => { controller?.abort(); window.clearInterval(timer); };
  }, [revision, reload]);

  useEffect(() => {
    if (!editing || creators) return;
    const controller = new AbortController();
    dropperApi("/creators", "GET", undefined, controller.signal).then(({ creators }) => {
      if (!controller.signal.aborted) setCreators(creators);
    }).catch((failure) => {
      if (!controller.signal.aborted) {
        setDraft(null);
        setError(failure.message);
      }
    });
    return () => controller.abort();
  }, [editing, creators]);

  function edit(chain) {
    setError("");
    setNotice("");
    setDraft(chain ? { ...chain, enabled: Boolean(chain.enabled),
      send_time: chain.steps[0].send_time,
      steps: chain.steps.map((step) => ({ ...step, key: crypto.randomUUID(), file: null })),
    } : newChain());
  }

  async function sendNow() {
    if (sending.current || !sendTarget) return;
    sending.current = true;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await dropperApi("/manual-drops", "POST", { id: sendTarget.id, revision: sendTarget.revision });
      setNotice("Envío de la cadena solicitado");
    } catch (failure) {
      setError(failure.message);
    } finally {
      sending.current = false;
      setBusy(false);
      setReload((value) => value + 1);
    }
  }

  const change = (field, value) => setDraft((current) => ({ ...current, [field]: value }));
  const changeStep = (key, fields) => setDraft((current) => ({
    ...current, steps: current.steps.map((step) => step.key === key ? { ...step, ...fields } : step),
  }));
  function move(position, offset) {
    const next = [...draft.steps];
    [next[position], next[position + offset]] = [next[position + offset], next[position]];
    change("steps", next);
  }

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      for (const [index, step] of draft.steps.entries()) {
        if (!step.text.trim() && !step.photo && !step.file) throw new Error(`Agrega texto o foto a la publicación ${index + 1}`);
        if (step.file && (!["image/jpeg", "image/png"].includes(step.file.type) || step.file.size > 10_485_760)) {
          throw new Error(`La foto de la publicación ${index + 1} debe ser JPEG o PNG de hasta 10 MB`);
        }
      }
      const steps = [];
      for (const step of draft.steps) {
        let photo = step.photo;
        if (step.file) {
          const ext = step.file.type === "image/png" ? "png" : "jpg";
          photo = `${draft.id}/${crypto.randomUUID()}.${ext}`;
          const { error: uploadError } = await supabase.storage.from(bucket).upload(photo, step.file);
          if (uploadError) throw uploadError;
          changeStep(step.key, { photo, file: null });
        }
        steps.push({ send_time: draft.send_time, text: step.text, photo });
      }
      const { id, name, creator_id, enabled, revision: version } = draft;
      await dropperApi("/manual-drops", "PUT", { id, name, creator_id: Number(creator_id), enabled, revision: version, steps });
      setDraft(null);
      setReload((value) => value + 1);
      setNotice("Cadena de drops guardada");
    } catch (failure) {
      setError(failure.message || "No se pudo guardar la cadena");
    } finally {
      setBusy(false);
    }
  }

  const deliveryErrors = data?.deliveries.map(({ name, position, error }) =>
    `${name} · Publicación ${position}: ${error ?? "Envío sin confirmar. Revisa el feed."}`).join(" · ");
  return <AdminInitialContent loading={!data && !error} label="drops manuales">
  <section className="hf-section hers-manual-drops" aria-labelledby="hers-manual-drops-title">
    <AdminError id="manual-drops" section="Dropper" message={error} />
    <AdminError id="manual-deliveries" section="Dropper" message={deliveryErrors} />
    <AdminNotice id="manual-drops-saved" section="Dropper" message={notice} />
    <div className="hf-summary-head">
      <div><h2 id="hers-manual-drops-title">Drops manuales</h2><p>Envío diario · Hora de Caracas · Caducan después de 1 día</p></div>
      {data && !draft && <button type="button" className="hf-primary" disabled={busy} onClick={() => edit(null)}>
        <Plus size={16} aria-hidden="true" /> Nueva cadena
      </button>}
    </div>
    {data && !draft && (data.chains.length ? <ul className="hers-manual-chains">{data.chains.map((chain) =>
      <li key={chain.id}>
        <div><strong>{chain.name}</strong><span>{chain.creator_name} · {chain.steps.length} publicaciones</span></div>
        <span>{chain.enabled ? `Diaria · ${chain.steps[0].send_time}${chain.steps.some(({ send_time }) => send_time !== chain.steps[0].send_time) ? " (primera publicación)" : ""} · Desde ${chain.start_date}` : "Pausada"}</span>
        <div className="hers-manual-chain-actions">
          <button type="button" disabled={busy} onClick={() => edit(chain)}>Editar</button>
          <button type="button" disabled={busy || chain.started_today || chain.send_now_date === data.today} onClick={() => {
            setSendTarget(chain);
            dialog.current.showModal();
          }}>{chain.send_now_date === data.today ? "Envío solicitado hoy" : chain.started_today ? "Envío iniciado hoy" : "Enviar ahora"}</button>
        </div>
      </li>
    )}</ul> : <p className="hf-empty">Sin cadenas configuradas</p>)}
    {draft && !creators && <AdminInitialContent loading label="modelos" />}
    {draft && creators && <form className="hers-manual-form" onSubmit={save}>
      <fieldset className="hf-form" disabled={busy}>
        <label>Nombre de la cadena<input value={draft.name} maxLength={120} required onChange={(e) => change("name", e.target.value)} /></label>
        <label>Modelo<select value={draft.creator_id} required onChange={(e) => change("creator_id", e.target.value)}>
          <option value="">Selecciona una modelo</option>
          {draft.creator_id && !creators.some(({ external_id }) => external_id === Number(draft.creator_id)) &&
            <option value={draft.creator_id} disabled>{draft.creator_name}</option>}
          {creators.map(({ external_id, name }) => <option key={external_id} value={external_id}>{name}</option>)}
        </select></label>
        <ScheduleTime value={draft.send_time} onChange={(time) => change("send_time", time)} />
        <label className="hers-manual-check">
          <input type="checkbox" checked={draft.enabled} onChange={(e) => change("enabled", e.target.checked)} /> Enviar todos los días
        </label>
      </fieldset>
      {draft.steps.map((step, index) => <fieldset key={step.key} className="hf-form hers-manual-step" disabled={busy}>
        <legend>Publicación {index + 1}</legend>
        <label>Foto<input type="file" accept="image/jpeg,image/png" disabled={!data.photos_configured}
          onChange={(e) => changeStep(step.key, { file: e.target.files[0] ?? null })} />
          {step.file && <PhotoPreview file={step.file} />}
          {step.photo && <button type="button" onClick={() => changeStep(step.key, { photo: null, file: null })}>Quitar foto guardada</button>}
        </label>
        <label className="hf-full-field">Texto<textarea rows={3} maxLength={4000} value={step.text}
          onChange={(e) => changeStep(step.key, { text: e.target.value })} /></label>
        <div className="hf-actions hf-full-field">
          <button type="button" aria-label={`Subir publicación ${index + 1}`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={17} /></button>
          <button type="button" aria-label={`Bajar publicación ${index + 1}`} disabled={index + 1 === draft.steps.length} onClick={() => move(index, 1)}><ArrowDown size={17} /></button>
          <button type="button" aria-label={`Quitar publicación ${index + 1}`} disabled={draft.steps.length === 1}
            onClick={() => change("steps", draft.steps.filter(({ key }) => key !== step.key))}><X size={17} /></button>
        </div>
      </fieldset>)}
      {!data.photos_configured && <p>El almacenamiento de fotos aún no está conectado.</p>}
      <div className="hf-actions">
        <button type="button" disabled={busy || draft.steps.length >= 50} onClick={() => change("steps", [...draft.steps, newStep()])}>Agregar publicación</button>
        <button type="button" disabled={busy} onClick={() => setDraft(null)}>Cancelar</button>
        <button type="submit" className="hf-primary" disabled={busy}>{busy ? "Guardando…" : "Guardar cadena"}</button>
      </div>
    </form>}
    <ConfirmAction dialog={dialog} title="Enviar cadena ahora" label="Enviar ahora" onConfirm={sendNow}>
      Se iniciará el envío de {sendTarget?.name} para {sendTarget?.creator_name}.
    </ConfirmAction>
  </section>
  </AdminInitialContent>;
}

const options = (count) => Array.from({ length: count }, (_, index) => String(index).padStart(2, "0"));
const hours = options(24);
const minutes = options(60);

function ScheduleTime({ value, onChange }) {
  const [hour, minute] = value.split(":");
  return <div className="hers-manual-time">
    <span>Hora de envío diario</span>
    <div>
      <select required aria-label="Hora" value={hour} onChange={(event) => onChange(`${event.target.value}:${minute}`)}>
        <option value="">HH</option>
        {hours.map((hour) => <option key={hour}>{hour}</option>)}
      </select>
      <span aria-hidden="true">:</span>
      <select required aria-label="Minutos" value={minute} onChange={(event) => onChange(`${hour}:${event.target.value}`)}>
        <option value="">MM</option>
        {minutes.map((minute) => <option key={minute}>{minute}</option>)}
      </select>
    </div>
  </div>;
}

function PhotoPreview({ file }) {
  const image = useRef(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={image} className="hers-manual-photo" alt="Vista previa de la foto seleccionada" />;
}
