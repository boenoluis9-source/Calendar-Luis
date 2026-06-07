
import { useState, useEffect, useCallback, useRef } from "react";

// ============================================================
// TYPES & CONSTANTS
// ============================================================
const CYCLE_PHASES = {
  menstruation: { label: "Menstruación", color: "#F87171", bg: "#FEF2F2", icon: "🩸" },
  follicular: { label: "Folicular", color: "#60A5FA", bg: "#EFF6FF", icon: "🌱" },
  ovulation: { label: "Ovulación", color: "#34D399", bg: "#ECFDF5", icon: "🌡️" },
  luteal: { label: "Lútea", color: "#A78BFA", bg: "#F5F3FF", icon: "🌙" },
  fertile: { label: "Ventana Fértil", color: "#FBBF24", bg: "#FFFBEB", icon: "⭐" },
};

const SYMPTOMS_LIST = ["Cólicos","Fatiga","Acné","Náuseas","Dolor de cabeza","Dolor mamario","Cambios de humor","Hinchazón","Otro"];
const CONDITIONS_LIST = ["SOP","Endometriosis","Hipotiroidismo","Hipertiroidismo","Resistencia a la insulina","Adenomiosis","Otra","Ninguna","No lo sé"];
const CONTRACEPTIVE_LIST = ["Ninguno","Preservativo","Pastillas anticonceptivas","DIU hormonal","DIU de cobre","Implante","Inyección","Otro","Prefiero no responder"];
const CYCLE_DURATIONS = [21,24,26,28,30,32,35];
const PERIOD_DURATIONS = [3,4,5,6,7];

const MONTHS_ES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const DAYS_ES = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];

// ============================================================
// MEDICAL CALCULATIONS (based on WHO/ACOG/NHS guidelines)
// ============================================================
function calculateCycleData(
  lastPeriodDate,
  cycleDuration,
  periodDuration,
  regularity,
  sexEvents = [],
  contraceptive = null
) {
  const last = new Date(lastPeriodDate);
  const today = new Date();
  today.setHours(0,0,0,0);

  const avgCycle = cycleDuration || 28;
  const avgPeriod = periodDuration || 5;

  // Ovulation: typically 14 days before next period (Ogino-Knaus method)
  const ovulationDay = avgCycle - 14;

  // Fertile window: 5 days before ovulation + ovulation day (Wilcox et al., NEJM 1995)
  const fertileStart = ovulationDay - 5;
  const fertileEnd = ovulationDay + 1;

  const nextPeriod = new Date(last);
  nextPeriod.setDate(nextPeriod.getDate() + avgCycle);

  const ovulationDate = new Date(last);
  ovulationDate.setDate(ovulationDate.getDate() + ovulationDay);

  const fertileStartDate = new Date(last);
  fertileStartDate.setDate(fertileStartDate.getDate() + fertileStart);

  const fertileEndDate = new Date(last);
  fertileEndDate.setDate(fertileEndDate.getDate() + fertileEnd);

  // Day of cycle
  const dayOfCycle = Math.floor((today - last) / (1000 * 60 * 60 * 24)) + 1;
  const cycleDayNorm = ((dayOfCycle - 1) % avgCycle) + 1;

  // Current phase
  let currentPhase = "follicular";
  if (cycleDayNorm <= avgPeriod) {
    currentPhase = "menstruation";
  } else if (cycleDayNorm === ovulationDay) {
    currentPhase = "ovulation";
  } else if (cycleDayNorm >= fertileStart && cycleDayNorm <= fertileEnd) {
    currentPhase = "fertile";
  } else if (cycleDayNorm > ovulationDay) {
    currentPhase = "luteal";
  }
  // Days until next period
  const daysUntilNextPeriod = Math.ceil((nextPeriod - today) / (1000 * 60 * 60 * 24));

  // Pregnancy probability (based on Stirnemann et al. and ACOG guidelines)
  let pregnancyProb = 0;
  let probLevel = "Muy baja";
  let probColor = "#34D399";

  if (cycleDayNorm >= fertileStart && cycleDayNorm < ovulationDay) {
    // Fertile window (increasing probability)
    const daysBeforeOvulation = ovulationDay - cycleDayNorm;
    pregnancyProb = Math.round(15 + (5 - daysBeforeOvulation) * 5);
  } else if (cycleDayNorm === ovulationDay) {
    pregnancyProb = 33; // Peak (NEJM 1995 Wilcox data)
  } else if (cycleDayNorm === ovulationDay + 1) {
    pregnancyProb = 10;
  } else {
    pregnancyProb = 2; // <5% outside fertile window
  }

  pregnancyProb = Math.min(pregnancyProb, 38);
  const recentSex = sexEvents.some(event => {
  const diff =
    (today - new Date(event.date)) /
    (1000 * 60 * 60 * 24);

  return diff >= 0 && diff <= 7;
});

if (!recentSex) {
  pregnancyProb = 0;
}
const unprotectedSex = sexEvents.some(event => {
  const diff =
    (today - new Date(event.date)) /
    (1000 * 60 * 60 * 24);

  return (
    diff >= 0 &&
    diff <= 7 &&
    event.protection === "Sin protección"
  );
});

if (!unprotectedSex) {
  pregnancyProb *= 0.3;
}
if (contraceptive === "Pastillas anticonceptivas") {
  pregnancyProb *= 0.1;
}

if (
  contraceptive === "DIU hormonal" ||
  contraceptive === "DIU de cobre"
) {
  pregnancyProb *= 0.05;
}

if (contraceptive === "Implante") {
  pregnancyProb *= 0.02;
}
pregnancyProb = Math.round(pregnancyProb);
  // Relaciones registradas en los últimos 7 días


  if (pregnancyProb <= 5) { probLevel = "Muy baja"; probColor = "#34D399"; }
  else if (pregnancyProb <= 15) { probLevel = "Baja"; probColor = "#60A5FA"; }
  else if (pregnancyProb <= 25) { probLevel = "Moderada"; probColor = "#FBBF24"; }
  else if (pregnancyProb <= 35) { probLevel = "Alta"; probColor = "#F97316"; }
  else { probLevel = "Muy alta"; probColor = "#F87171"; }

  // Confidence level based on regularity
  let confidence = "Alta";
  let confidenceNote = "";
  if (regularity === "Muy irregulares" || regularity === "No lo sé") {
    confidence = "Baja";
    confidenceNote = "Los ciclos irregulares reducen la precisión de las estimaciones.";
  } else if (regularity === "Algo irregulares") {
    confidence = "Media";
    confidenceNote = "La irregularidad moderada puede afectar la precisión.";
  }

  return {
    nextPeriod, ovulationDate, fertileStartDate, fertileEndDate,
    currentPhase, dayOfCycle: cycleDayNorm, daysUntilNextPeriod,
    pregnancyProb, probLevel, probColor, confidence, confidenceNote,
    ovulationDay, fertileStart, fertileEnd, avgCycle, avgPeriod
  };
}

function getDayPhase(date, lastPeriodDate, cycleDuration, periodDuration) {
  const last = new Date(lastPeriodDate);
  const d = new Date(date);
  d.setHours(0,0,0,0);
  last.setHours(0,0,0,0);

  const avgCycle = cycleDuration || 28;
  const avgPeriod = periodDuration || 5;
  const ovulationDay = avgCycle - 14;
  const fertileStart = ovulationDay - 5;
  const fertileEnd = ovulationDay + 1;

  const diffDays = Math.floor((d - last) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    // Before last period — calculate backwards
    const cyclesBefore = Math.ceil(Math.abs(diffDays) / avgCycle);
    const adjustedLast = new Date(last);
    adjustedLast.setDate(adjustedLast.getDate() - cyclesBefore * avgCycle);
    const diff2 = Math.floor((d - adjustedLast) / (1000 * 60 * 60 * 24));
    const dayInCycle = ((diff2 % avgCycle) + avgCycle) % avgCycle + 1;
    return getDayPhaseFromCycleDay(dayInCycle, avgPeriod, fertileStart, fertileEnd, ovulationDay);
  }

  const dayInCycle = (diffDays % avgCycle) + 1;
  return getDayPhaseFromCycleDay(dayInCycle, avgPeriod, fertileStart, fertileEnd, ovulationDay);
}

function getDayPhaseFromCycleDay(dayInCycle, avgPeriod, fertileStart, fertileEnd, ovulationDay) {
  if (dayInCycle <= avgPeriod) return "menstruation";
  if (dayInCycle === ovulationDay) return "ovulation";
  if (dayInCycle >= fertileStart && dayInCycle <= fertileEnd) return "fertile";
  if (dayInCycle > ovulationDay) return "luteal";
  return "follicular";
}

// ============================================================
// STORAGE
// ============================================================
const STORAGE_KEY = "calendarLuis_v1";

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch(e) { console.error(e); }
}

function formatDate(date, short = false) {
  if (!date) return "";

  if (date instanceof Date) {
    const day = date.getDate();
    const month = date.getMonth();

    if (short) {
      return `${day} ${MONTHS_ES[month].slice(0,3)}`;
    }

    return `${day} de ${MONTHS_ES[month]} de ${date.getFullYear()}`;
  }

  const [year, month, day] = String(date).split("-");

  if (short) {
    return `${Number(day)} ${MONTHS_ES[Number(month)-1].slice(0,3)}`;
  }

  return `${Number(day)} de ${MONTHS_ES[Number(month)-1]} de ${year}`;
}

function isSameDay(a, b) {
  if (!a || !b) return false;

  const dateA =
    typeof a === "string"
      ? a
      : formatLocalDate(new Date(a));

  const dateB =
    typeof b === "string"
      ? b
      : formatLocalDate(new Date(b));

  return dateA === dateB;
}

function formatLocalDate(date) {

  const year = date.getFullYear();

  const month = String(date.getMonth() + 1).padStart(2, "0");

  const day = String(date.getDate()).padStart(2, "0");



  return `${year}-${month}-${day}`;

}

// ============================================================
// ONBOARDING COMPONENT
// ============================================================
function Onboarding({ onComplete, importData }) {
  const [step, setStep] = useState(0); // 0 = welcome
  const [data, setData] = useState({
    lastPeriod: "", periodDuration: 5, cycleDuration: 28,
    regularity: "Regulares", conditions: [], contraceptive: "Ninguno",
    recentSex: [], emergencyPill: null, treatments: [],
  });
  const [customCycle, setCustomCycle] = useState("");
  const [customPeriod, setCustomPeriod] = useState("");
  const [showCustomCycle, setShowCustomCycle] = useState(false);
  const [showCustomPeriod, setShowCustomPeriod] = useState(false);

  const totalSteps = 10;

  const handleNext = () => {
    if (step < totalSteps) setStep(step + 1);
    else {
      const finalData = {
        ...data,
        cycleDuration: showCustomCycle ? parseInt(customCycle) || 28 : data.cycleDuration,
        periodDuration: showCustomPeriod ? parseInt(customPeriod) || 5 : data.periodDuration,
        sexEvents: data.recentSex,
        emergencyPills: data.emergencyPill ? [data.emergencyPill] : [],
        treatments: data.treatments,
        symptoms: [],
        notes: [],
        periods: [{ date: data.lastPeriod, duration: data.periodDuration }],
        setupComplete: true,
        createdAt: new Date().toISOString(),
      };
      onComplete(finalData);
    }
  };

  const progress = step === 0 ? 0 : Math.round((step / totalSteps) * 100);

  return (
    <div style={{
      minHeight: "100vh", background: "linear-gradient(135deg, #0F172A 0%, #1E3A5F 50%, #0F172A 100%)",
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      padding: "24px 20px", fontFamily: "'Georgia', serif",
    }}>
      {/* Logo */}
      <div style={{ marginBottom: 32, textAlign: "center" }}>
        <div style={{
          width: 64, height: 64, borderRadius: "50%",
          background: "rgba(37,99,235,0.2)", border: "2px solid #2563EB",
          display: "flex", alignItems: "center", justifyContent: "center",
          margin: "0 auto 12px", fontSize: 28,
        }}>🗓️</div>
        <h1 style={{ color: "#fff", fontSize: 26, fontWeight: "bold", margin: 0, letterSpacing: "-0.5px" }}>Calendar Luis</h1>
      </div>

      {/* Progress bar */}
      {step > 0 && (
        <div style={{ width: "100%", maxWidth: 440, marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
            <span style={{ color: "#94A3B8", fontSize: 13 }}>Paso {step} de {totalSteps}</span>
            <span style={{ color: "#60A5FA", fontSize: 13 }}>{progress}%</span>
          </div>
          <div style={{ background: "rgba(255,255,255,0.1)", borderRadius: 999, height: 6 }}>
            <div style={{
              width: `${progress}%`, height: "100%", borderRadius: 999,
              background: "linear-gradient(90deg, #2563EB, #60A5FA)",
              transition: "width 0.4s ease",
            }} />
          </div>
        </div>
      )}

      {/* Card */}
      <div style={{
        background: "rgba(255,255,255,0.05)", backdropFilter: "blur(12px)",
        border: "1px solid rgba(255,255,255,0.1)", borderRadius: 24,
        padding: "32px 28px", width: "100%", maxWidth: 440,
        boxShadow: "0 25px 50px rgba(0,0,0,0.4)",
      }}>
        {/* WELCOME */}
        {step === 0 && (
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>🌸</div>
            <h2 style={{ color: "#fff", fontSize: 22, marginBottom: 12 }}>Bienvenida a Calendar Luis</h2>
            <p style={{ color: "#94A3B8", lineHeight: 1.7, marginBottom: 28, fontSize: 15 }}>
              Esta aplicación te ayudará a organizar y comprender mejor los ciclos menstruales mediante registros y estimaciones personalizadas basadas en referencias médicas (OMS, ACOG, NHS).
            </p>
            <div style={{
              background: "rgba(37,99,235,0.1)", border: "1px solid rgba(37,99,235,0.3)",
              borderRadius: 12, padding: "12px 16px", marginBottom: 28, textAlign: "left",
            }}>
              <p style={{ color: "#60A5FA", fontSize: 13, margin: 0, lineHeight: 1.6 }}>
                ⚕️ <strong>Aviso médico:</strong> Las estimaciones son orientativas y no constituyen diagnóstico médico. Siempre consulta con un profesional de salud.
              </p>
            </div>
            <button
  onClick={() => document.getElementById("restore-backup").click()}
  style={{
    ...btnSecondary,
    width: "100%",
    marginTop: 12
  }}
>
  📥 Restaurar respaldo
</button>

<input
  id="restore-backup"
  type="file"
  accept=".json"
  style={{ display: "none" }}
  onChange={importData}
/>
          </div>
        )}

        {/* STEP 1 - Last period */}
        {step === 1 && (
          <div>
            <StepHeader icon="🩸" title="Última menstruación" subtitle="¿Cuál fue el primer día de tu última menstruación?" />
            <input type="date" value={data.lastPeriod} max={new Date().toISOString().split("T")[0]}
              onChange={e => setData({...data, lastPeriod: e.target.value})}
              style={inputStyle} />
            <p style={hintText}>Esta fecha es necesaria para iniciar todos los cálculos del ciclo.</p>
          </div>
        )}

        {/* STEP 2 - Period duration */}
        {step === 2 && (
          <div>
            <StepHeader icon="📅" title="Duración de la menstruación" subtitle="¿Cuántos días suele durar tu menstruación?" />
            <div style={optionGrid}>
              {PERIOD_DURATIONS.map(d => (
                <OptionBtn key={d} label={`${d} días`} selected={data.periodDuration === d && !showCustomPeriod}
                  onClick={() => { setData({...data, periodDuration: d}); setShowCustomPeriod(false); }} />
              ))}
              <OptionBtn label="Más de 7" selected={data.periodDuration > 7 && !showCustomPeriod}
                onClick={() => { setData({...data, periodDuration: 8}); setShowCustomPeriod(false); }} />
              <OptionBtn label="Personalizado" selected={showCustomPeriod}
                onClick={() => setShowCustomPeriod(true)} />
              <OptionBtn label="No lo sé" selected={data.periodDuration === 5 && !showCustomPeriod}
                onClick={() => { setData({...data, periodDuration: 5}); setShowCustomPeriod(false); }} />
            </div>
            {showCustomPeriod && (
              <input type="number" min="1" max="15" value={customPeriod} placeholder="Ej: 6"
                onChange={e => setCustomPeriod(e.target.value)} style={{...inputStyle, marginTop: 12}} />
            )}
          </div>
        )}

        {/* STEP 3 - Cycle duration */}
        {step === 3 && (
          <div>
            <StepHeader icon="🔄" title="Duración del ciclo" subtitle="¿Cuántos días suele durar tu ciclo menstrual completo?" />
            <div style={optionGrid}>
              {CYCLE_DURATIONS.map(d => (
                <OptionBtn key={d} label={`${d} días`} selected={data.cycleDuration === d && !showCustomCycle}
                  onClick={() => { setData({...data, cycleDuration: d}); setShowCustomCycle(false); }} />
              ))}
              <OptionBtn label="Personalizado" selected={showCustomCycle}
                onClick={() => setShowCustomCycle(true)} />
              <OptionBtn label="No lo sé" selected={data.cycleDuration === 28 && !showCustomCycle}
                onClick={() => { setData({...data, cycleDuration: 28}); setShowCustomCycle(false); }} />
            </div>
            {showCustomCycle && (
              <input type="number" min="15" max="60" value={customCycle} placeholder="Ej: 29"
                onChange={e => setCustomCycle(e.target.value)} style={{...inputStyle, marginTop: 12}} />
            )}
            <p style={hintText}>El ciclo promedio es 28 días (OMS), pero varía entre 21 y 35 días en ciclos normales.</p>
          </div>
        )}

        {/* STEP 4 - Regularity */}
        {step === 4 && (
          <div>
            <StepHeader icon="📊" title="Regularidad" subtitle="¿Cómo suelen comportarse tus ciclos?" />
            <div style={{display:"flex",flexDirection:"column",gap:10}}>
              {["Muy regulares","Regulares","Algo irregulares","Muy irregulares","No lo sé"].map(opt => (
                <button key={opt} onClick={() => setData({...data, regularity: opt})} style={{
                  ...listOptionBtn, background: data.regularity === opt ? "rgba(37,99,235,0.2)" : "rgba(255,255,255,0.04)",
                  borderColor: data.regularity === opt ? "#2563EB" : "rgba(255,255,255,0.1)",
                }}>
                  <span style={{ color: "#fff" }}>{opt}</span>
                  {data.regularity === opt && <span style={{color:"#60A5FA"}}>✓</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* STEP 5 - Medical conditions */}
        {step === 5 && (
          <div>
            <StepHeader icon="🏥" title="Condiciones médicas" subtitle="Selecciona hasta 3 condiciones (opcional)" />
            <div style={optionGrid}>
              {CONDITIONS_LIST.map(c => {
                const sel = data.conditions.includes(c);
                return (
                  <OptionBtn key={c} label={c} selected={sel} onClick={() => {
                    if (sel) setData({...data, conditions: data.conditions.filter(x=>x!==c)});
                    else if (data.conditions.length < 3) setData({...data, conditions: [...data.conditions, c]});
                  }} />
                );
              })}
            </div>
            <p style={hintText}>Esta información ayuda a contextualizar las estimaciones.</p>
          </div>
        )}

        {/* STEP 6 - Contraceptive */}
        {step === 6 && (
          <div>
            <StepHeader icon="🛡️" title="Método anticonceptivo" subtitle="¿Qué método utilizas actualmente?" />
            <div style={{display:"flex",flexDirection:"column",gap:10}}>
              {CONTRACEPTIVE_LIST.map(opt => (
                <button key={opt} onClick={() => setData({...data, contraceptive: opt})} style={{
                  ...listOptionBtn, background: data.contraceptive === opt ? "rgba(37,99,235,0.2)" : "rgba(255,255,255,0.04)",
                  borderColor: data.contraceptive === opt ? "#2563EB" : "rgba(255,255,255,0.1)",
                }}>
                  <span style={{color:"#fff"}}>{opt}</span>
                  {data.contraceptive === opt && <span style={{color:"#60A5FA"}}>✓</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* STEP 7 - Recent sex */}
        {step === 7 && (
          <div>
            <StepHeader icon="❤️" title="Relaciones sexuales recientes" subtitle="¿Deseas registrar relaciones sexuales recientes? (Opcional)" />
            <QuickSexForm onAdd={(ev) => setData({...data, recentSex: [...data.recentSex, ev]})} events={data.recentSex} />
          </div>
        )}

        {/* STEP 8 - Emergency pill */}
        {step === 8 && (
          <div>
            <StepHeader icon="💊" title="Pastilla de emergencia" subtitle="¿Se ha utilizado recientemente? (Opcional)" />
            <EmergencyPillForm value={data.emergencyPill} onChange={(v) => setData({...data, emergencyPill: v})} />
          </div>
        )}

        {/* STEP 9 - Treatments */}
        {step === 9 && (
          <div>
            <StepHeader icon="💉" title="Tratamientos actuales" subtitle="¿Existe algún tratamiento que pueda afectar el ciclo? (Opcional)" />
            <QuickTreatmentForm onAdd={(t) => setData({...data, treatments: [...data.treatments, t]})} items={data.treatments} />
          </div>
        )}

        {/* STEP 10 - Summary */}
        {step === 10 && (
          <div>
            <StepHeader icon="✅" title="Resumen" subtitle="Revisa tu información antes de crear el calendario" />
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {[
                ["🩸 Última menstruación", formatDate(data.lastPeriod) || "No especificado"],
                ["📅 Duración menstruación", `${showCustomPeriod ? customPeriod : data.periodDuration} días`],
                ["🔄 Duración del ciclo", `${showCustomCycle ? customCycle : data.cycleDuration} días`],
                ["📊 Regularidad", data.regularity],
                ["🏥 Condiciones", data.conditions.length ? data.conditions.join(", ") : "Ninguna"],
                ["🛡️ Anticonceptivo", data.contraceptive],
                ["❤️ Relaciones registradas", data.recentSex.length],
                ["💊 Pastilla emergencia", data.emergencyPill ? "Registrada" : "No"],
                ["💉 Tratamientos", data.treatments.length],
              ].map(([k,v]) => (
                <div key={k} style={{
                  display:"flex",justifyContent:"space-between",alignItems:"center",
                  background:"rgba(255,255,255,0.04)",borderRadius:10,padding:"10px 14px",
                  border:"1px solid rgba(255,255,255,0.08)",
                }}>
                  <span style={{color:"#94A3B8",fontSize:13}}>{k}</span>
                  <span style={{color:"#fff",fontSize:13,fontWeight:500}}>{v}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Navigation */}
<div style={{
  display: "flex",
  gap: 12,
  marginTop: 28,
  justifyContent: "space-between",
  flexDirection: step === 0 ? "column" : "row"
}}>

  {step > 0 && (
    <button
      onClick={() => setStep(step - 1)}
      style={btnSecondary}
    >
      ← Atrás
    </button>
  )}

  <button
    onClick={handleNext}
    disabled={step === 1 && !data.lastPeriod}
    style={{
      ...btnPrimary,
      flex: 1,
      opacity: step === 1 && !data.lastPeriod ? 0.5 : 1,
    }}
  >
    {step === 0
      ? "🆕 Crear nuevo perfil"
      : step === 10
      ? "🗓️ Crear calendario personalizado"
      : "Continuar →"}
  </button>

  {step === 0 && (
    <>
      <button
        onClick={() =>
          document.getElementById("restore-backup").click()
        }
        style={{
          ...btnSecondary,
          width: "100%"
        }}
      >
        📥 Restaurar respaldo
      </button>

      <input
        id="restore-backup"
        type="file"
        accept=".json"
        onChange={importData}
        style={{ display: "none" }}
      />
    </>
  )}

</div>
      </div>
    </div>
  );
}

// Sub-components for onboarding
function StepHeader({ icon, title, subtitle }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ fontSize: 32, marginBottom: 8 }}>{icon}</div>
      <h2 style={{ color: "#fff", fontSize: 18, marginBottom: 6 }}>{title}</h2>
      <p style={{ color: "#94A3B8", fontSize: 14, lineHeight: 1.5 }}>{subtitle}</p>
    </div>
  );
}

function OptionBtn({ label, selected, onClick }) {
  return (
    <button onClick={onClick} style={{
      background: selected ? "rgba(37,99,235,0.25)" : "rgba(255,255,255,0.05)",
      border: `1px solid ${selected ? "#2563EB" : "rgba(255,255,255,0.1)"}`,
      borderRadius: 10, padding: "10px 12px", cursor: "pointer",
      color: selected ? "#60A5FA" : "#CBD5E1", fontSize: 13,
      fontWeight: selected ? 600 : 400, transition: "all 0.2s",
      textAlign: "center",
    }}>{label}</button>
  );
}

function QuickSexForm({ onAdd, events }) {
  const [date, setDate] = useState("");
  const [protection, setProtection] = useState("Con protección");
  const [notes, setNotes] = useState("");

  return (
    <div>
      {events.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          {events.map((e,i) => (
            <div key={i} style={{
              background:"rgba(255,255,255,0.04)",borderRadius:8,padding:"8px 12px",
              marginBottom:6,fontSize:13,color:"#94A3B8",
              border:"1px solid rgba(255,255,255,0.08)",
            }}>❤️ {formatDate(e.date, true)} — {e.protection}</div>
          ))}
        </div>
      )}
      <input type="date" value={date} onChange={e=>setDate(e.target.value)}
        max={new Date().toISOString().split("T")[0]} style={{...inputStyle,marginBottom:10}} />
      <select value={protection} onChange={e=>setProtection(e.target.value)}
        style={{...inputStyle,marginBottom:10}}>
        <option>Con protección</option>
        <option>Sin protección</option>
      </select>
      <input type="text" value={notes} onChange={e=>setNotes(e.target.value)}
        placeholder="Observaciones (opcional)" style={{...inputStyle,marginBottom:10}} />
      <button onClick={() => { if(date){ onAdd({date,protection,notes}); setDate(""); setNotes(""); }}}
        style={{...btnPrimary,width:"100%",fontSize:14}}>
        + Agregar relación
      </button>
    </div>
  );
}

function EmergencyPillForm({ value, onChange }) {
  const [show, setShow] = useState(false);
  const [form, setForm] = useState({ date:"", brand:"", hours:"" });

  if (!show && !value) return (
    <div>
      <button onClick={() => setShow(true)} style={{...btnSecondary,width:"100%"}}>+ Registrar pastilla de emergencia</button>
      <p style={hintText}>Puedes omitir este paso si no aplica.</p>
    </div>
  );

  return (
    <div style={{display:"flex",flexDirection:"column",gap:10}}>
      {value && <div style={{background:"rgba(37,99,235,0.1)",borderRadius:8,padding:"10px 12px",fontSize:13,color:"#60A5FA",border:"1px solid rgba(37,99,235,0.3)"}}>
        💊 Registrada: {formatDate(value.date, true)} — {value.brand || "Marca no especificada"}
      </div>}
      <input type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})}
        max={new Date().toISOString().split("T")[0]} style={inputStyle} />
      <input type="text" value={form.brand} onChange={e=>setForm({...form,brand:e.target.value})}
        placeholder="Marca (ej: Postinor, Plan B)" style={inputStyle} />
      <input type="number" value={form.hours} onChange={e=>setForm({...form,hours:e.target.value})}
        placeholder="Horas después de la relación" style={inputStyle} />
      <button onClick={() => { if(form.date){ onChange(form); setShow(false); }}}
        style={{...btnPrimary,width:"100%"}}>Guardar</button>
    </div>
  );
}

function QuickTreatmentForm({ onAdd, items }) {
  const [form, setForm] = useState({name:"",start:"",end:"",description:""});
  const [show, setShow] = useState(false);

  return (
    <div>
      {items.map((t,i) => (
        <div key={i} style={{background:"rgba(255,255,255,0.04)",borderRadius:8,padding:"8px 12px",marginBottom:6,fontSize:13,color:"#94A3B8",border:"1px solid rgba(255,255,255,0.08)"}}>
          💉 {t.name}
        </div>
      ))}
      {show && (
        <div style={{display:"flex",flexDirection:"column",gap:10,marginBottom:12}}>
          <input type="text" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Nombre del tratamiento" style={inputStyle} />
          <input type="date" value={form.start} onChange={e=>setForm({...form,start:e.target.value})} style={inputStyle} />
          <input type="date" value={form.end} onChange={e=>setForm({...form,end:e.target.value})} style={inputStyle} />
          <input type="text" value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Descripción (opcional)" style={inputStyle} />
          <button onClick={() => { if(form.name){ onAdd(form); setForm({name:"",start:"",end:"",description:""}); setShow(false); }}}
            style={{...btnPrimary,width:"100%"}}>Agregar tratamiento</button>
        </div>
      )}
      <button onClick={() => setShow(!show)} style={{...btnSecondary,width:"100%"}}>
        {show ? "Cancelar" : "+ Agregar tratamiento"}
      </button>
      <p style={hintText}>Puedes omitir este paso si no aplica.</p>
    </div>
  );
}

// ============================================================
// MAIN APP
// ============================================================
function App() {
  const [appData, setAppData] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState("home");
  const [selectedDay, setSelectedDay] = useState(null);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [notification, setNotification] = useState(null);

  useEffect(() => {
    const saved = loadData();
    if (saved && saved.setupComplete) {
      setAppData(saved);
    }
    setLoaded(true);
  }, []);

  const updateData = (newData) => {
    setAppData(newData);
    saveData(newData);
    showNotif("✅ Guardado correctamente");
  };

const exportData = () => {
  const dataStr = JSON.stringify(appData, null, 2);

  const blob = new Blob(
    [dataStr],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");

  a.href = url;
  a.download = `calendar-luis-backup-${Date.now()}.json`;

  a.click();

  URL.revokeObjectURL(url);

  showNotif("📤 Respaldo exportado");
};

const importData = (event) => {
  const file = event.target.files?.[0];

  if (!file) return;

  const reader = new FileReader();

  reader.onload = (e) => {
    try {
      const importedData = JSON.parse(e.target.result);

      const confirmed = window.confirm(
        "Esto reemplazará todos los datos actuales. ¿Continuar?"
      );

      if (!confirmed) return;

      setAppData(importedData);
      saveData(importedData);

      showNotif("📥 Datos importados correctamente");
    } catch {
      alert("Archivo inválido");
    }
  };

  reader.readAsText(file);
};

  const showNotif = (msg) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 2500);
  };

  const handleOnboardingComplete = (data) => {
    saveData(data);
    setAppData(data);
  };

  const handleReset = () => {
    localStorage.removeItem(STORAGE_KEY);
    setAppData(null);
  };

  if (!loaded) return null;
  if (!appData || !appData.setupComplete)
  return (
    <Onboarding
      onComplete={handleOnboardingComplete}
      importData={importData}
    />
  );

  const cycleCalc = calculateCycleData(
    appData.periods?.[0]?.date || appData.lastPeriod,
    appData.cycleDuration,
    appData.periodDuration,
    appData.regularity,
    appData.sexEvents,
    appData.contraceptive
  );

  return (
    <div style={{
      minHeight: "100vh", background: "#0F172A",
      display: "flex", flexDirection: "column", alignItems: "center",
      fontFamily: "'Georgia', serif",
    }}>
      {/* Notification */}
      {notification && (
        <div style={{
          position: "fixed", top: 20, left: "50%", transform: "translateX(-50%)",
          background: "#1E3A5F", border: "1px solid #2563EB", borderRadius: 12,
          padding: "10px 20px", color: "#60A5FA", fontSize: 14, zIndex: 9999,
          animation: "fadeIn 0.3s ease",
        }}>{notification}</div>
      )}

      {/* Phone frame */}
      <div style={{
        width: "100%", maxWidth: 430, minHeight: "100vh",
        background: "#0F172A", position: "relative",
        paddingBottom: 80,
      }}>
        {/* Header */}
        <div style={{
          background: "rgba(15,23,42,0.95)", backdropFilter: "blur(8px)",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          padding: "16px 20px 12px", position: "sticky", top: 0, zIndex: 100,
          display: "flex", alignItems: "center", justifyContent: "space-between",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 22 }}>🗓️</span>
            <span style={{ color: "#fff", fontSize: 18, fontWeight: "bold", letterSpacing: "-0.3px" }}>Calendar Luis</span>
          </div>
          <button onClick={handleReset} style={{
            background: "transparent", border: "none", color: "#475569",
            cursor: "pointer", fontSize: 12,
          }}>↺ Reset</button>
        </div>

        {/* Content */}
        <div style={{ flex: 1 }}>
          {activeTab === "home" && (
  <HomeScreen
    cycleCalc={cycleCalc}
    appData={appData}
    updateData={updateData}
  />
)}
          {activeTab === "calendar" && (
            <CalendarScreen appData={appData} cycleCalc={cycleCalc}
              currentMonth={currentMonth} setCurrentMonth={setCurrentMonth}
              onSelectDay={(day) => { setSelectedDay(day); setActiveTab("day"); }}
            />
          )}
          {activeTab === "day" && selectedDay && (
            <DayScreen date={selectedDay} appData={appData} cycleCalc={cycleCalc}
              onBack={() => setActiveTab("calendar")}
              updateData={updateData}
            />
          )}
          {activeTab === "stats" && <StatsScreen appData={appData} cycleCalc={cycleCalc} />}
          {activeTab === "settings" && (
  <SettingsScreen
    appData={appData}
    updateData={updateData}
    onReset={handleReset}
    exportData={exportData}
    importData={importData}
  />
)}
        </div>

        {/* FAB */}
        {activeTab !== "day" && (
          <button onClick={() => setShowRegisterModal(true)} style={{
            position: "fixed", bottom: 90, right: "calc(50% - 215px + 16px)",
            width: 56, height: 56, borderRadius: "50%",
            background: "linear-gradient(135deg, #2563EB, #3B82F6)",
            border: "none", cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 24, color: "#fff",
            boxShadow: "0 4px 20px rgba(37,99,235,0.5)",
            zIndex: 200, transition: "transform 0.2s",
          }}>+</button>
        )}

        {/* Bottom Nav */}
        <div style={{
          position: "fixed", bottom: 0, left: "50%", transform: "translateX(-50%)",
          width: "100%", maxWidth: 430,
          background: "rgba(15,23,42,0.97)", backdropFilter: "blur(12px)",
          borderTop: "1px solid rgba(255,255,255,0.08)",
          display: "flex", justifyContent: "space-around", alignItems: "center",
          padding: "8px 0 12px", zIndex: 150,
        }}>
          {[
            {id:"home", icon:"🏠", label:"Inicio"},
            {id:"calendar", icon:"📅", label:"Calendario"},
            {id:"stats", icon:"📊", label:"Stats"},
            {id:"settings", icon:"⚙️", label:"Config"},
          ].map(tab => (
            <button key={tab.id} onClick={() => { setActiveTab(tab.id); setSelectedDay(null); }}
              style={{
                background:"transparent", border:"none", cursor:"pointer",
                display:"flex", flexDirection:"column", alignItems:"center", gap: 3,
                padding:"4px 16px",
              }}>
              <span style={{ fontSize: 20 }}>{tab.icon}</span>
              <span style={{
                fontSize: 10, color: activeTab === tab.id ? "#60A5FA" : "#475569",
                fontFamily: "sans-serif",
              }}>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Register Modal */}
        {showRegisterModal && (
          <RegisterModal appData={appData} updateData={(d) => { updateData(d); setShowRegisterModal(false); }}
            onClose={() => setShowRegisterModal(false)} />
        )}
      </div>
    </div>
  );
}

// ============================================================
// HOME SCREEN
// ============================================================
function HomeScreen({ appData, cycleCalc, updateData }) {
  const phase = CYCLE_PHASES[cycleCalc.currentPhase] || CYCLE_PHASES.follicular;

  return (
    <div style={{ padding: "20px 16px" }}>
      {/* Phase banner */}
      <div style={{
        background: `linear-gradient(135deg, ${phase.color}22, ${phase.color}44)`,
        border: `1px solid ${phase.color}55`, borderRadius: 20,
        padding: "20px 20px", marginBottom: 20,
        position: "relative", overflow: "hidden",
      }}>
        <div style={{ position: "absolute", right: 16, top: 16, fontSize: 40, opacity: 0.3 }}>
          {phase.icon}
        </div>
        <p style={{ color: phase.color, fontSize: 12, marginBottom: 4, fontFamily: "sans-serif", letterSpacing: 1 }}>FASE ACTUAL</p>
        <h2 style={{ color: "#fff", fontSize: 24, marginBottom: 4 }}>{phase.label}</h2>
        <p style={{ color: "#94A3B8", fontSize: 13, fontFamily: "sans-serif" }}>
          Día {cycleCalc.dayOfCycle} del ciclo
        </p>
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 6,
          background: "rgba(255,255,255,0.1)", borderRadius: 99, padding: "4px 12px", marginTop: 8,
        }}>
          <div style={{ width: 6, height: 6, borderRadius: "50%", background: cycleCalc.probColor }} />
          <span style={{ color: "#fff", fontSize: 12, fontFamily: "sans-serif" }}>
            Prob. embarazo: {cycleCalc.pregnancyProb}% ({cycleCalc.probLevel})
          </span>
        </div>
      </div>

      {/* Cards grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
        <DashCard
          icon="🩸" label="Próxima menstruación"
          main={cycleCalc.daysUntilNextPeriod > 0 ? `En ${cycleCalc.daysUntilNextPeriod} días` : "Hoy / Próximamente"}
          sub={formatDate(cycleCalc.nextPeriod, true)}
          color="#F87171"
          note={`Basado en ciclo de ${cycleCalc.avgCycle} días`}
        />
        <DashCard
          icon="🌡️" label="Ovulación estimada"
          main={formatDate(cycleCalc.ovulationDate, true)}
          sub={`Día ${cycleCalc.ovulationDay} del ciclo`}
          color="#34D399"
          note="Método Ogino-Knaus (ACOG)"
        />
        <DashCard
          icon="⭐" label="Ventana fértil"
          main={formatDate(cycleCalc.fertileStartDate, true)}
          sub={`hasta ${formatDate(cycleCalc.fertileEndDate, true)}`}
          color="#FBBF24"
          note="Basado en Wilcox et al., NEJM 1995"
        />
        <DashCard
          icon="🛡️" label="Anticonceptivo"
          main={appData.contraceptive || "No registrado"}
          sub=""
          color="#60A5FA"
          note=""
        />
      </div>

      {/* Confidence note */}
      {cycleCalc.confidenceNote && (
        <div style={{
          background: "rgba(251,191,36,0.1)", border: "1px solid rgba(251,191,36,0.3)",
          borderRadius: 12, padding: "12px 16px", marginBottom: 16,
        }}>
          <p style={{ color: "#FBBF24", fontSize: 13, margin: 0, fontFamily: "sans-serif" }}>
            ⚠️ Confianza {cycleCalc.confidence}: {cycleCalc.confidenceNote}
          </p>
        </div>
      )}

      {/* Recent events */}
      {appData.sexEvents && appData.sexEvents.length > 0 && (
        <div style={{
          background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: 16, padding: 16, marginBottom: 16,
        }}>
          <p style={{ color: "#94A3B8", fontSize: 12, marginBottom: 10, fontFamily: "sans-serif", letterSpacing: 1 }}>REGISTROS RECIENTES</p>
          {appData.sexEvents.slice(-3).reverse().map((ev, i) => (
            <div key={i} style={{
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  marginBottom: 8,
  paddingBottom: 8,
  borderBottom: i < 2 ? "1px solid rgba(255,255,255,0.06)" : "none",
}}>
  
  <div style={{
    display: "flex",
    alignItems: "center",
    gap: 10
  }}>
    <span style={{ fontSize: 16 }}>❤️</span>

    <div>
      <p style={{ color: "#fff", fontSize: 13, margin: 0 }}>
        {formatDate(ev.date, true)}
      </p>

      <p style={{
        color: "#475569",
        fontSize: 12,
        margin: 0,
        fontFamily: "sans-serif"
      }}>
        {ev.protection}
      </p>
    </div>
  </div>

  <button
  onClick={() => {
    const confirmed = window.confirm(
  `¿Eliminar el registro del ${formatDate(ev.date)}?`
);

    if (!confirmed) return;

    const updatedSexEvents =
      (appData.sexEvents || []).filter(
        (_, index) =>
          index !== appData.sexEvents.indexOf(ev)
      );

    updateData({
      ...appData,
      sexEvents: updatedSexEvents
    });
  }}
>
  🗑
</button>
</div>
          ))}
        </div>
      )}

      {/* Medical disclaimer */}
      <div style={{
        background: "rgba(15,23,42,0.5)", border: "1px solid rgba(255,255,255,0.06)",
        borderRadius: 12, padding: "12px 16px",
      }}>
        <p style={{ color: "#475569", fontSize: 11, margin: 0, fontFamily: "sans-serif", lineHeight: 1.6, textAlign: "center" }}>
          ⚕️ Las estimaciones son orientativas. No constituyen diagnóstico médico. Fuentes: OMS · ACOG · NHS · Mayo Clinic
        </p>
      </div>
    </div>
  );
}

function DashCard({ icon, label, main, sub, color, note }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div onClick={() => setExpanded(!expanded)} style={{
      background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
      borderRadius: 16, padding: "14px 14px", cursor: "pointer",
      transition: "all 0.2s",
    }}>
      <span style={{ fontSize: 20 }}>{icon}</span>
      <p style={{ color: "#94A3B8", fontSize: 11, margin: "6px 0 4px", fontFamily: "sans-serif" }}>{label}</p>
      <p style={{ color, fontSize: 14, fontWeight: "bold", margin: "0 0 2px" }}>{main}</p>
      {sub && <p style={{ color: "#CBD5E1", fontSize: 12, margin: 0, fontFamily: "sans-serif" }}>{sub}</p>}
      {expanded && note && (
        <p style={{ color: "#475569", fontSize: 11, margin: "8px 0 0", fontFamily: "sans-serif", lineHeight: 1.5 }}>ℹ️ {note}</p>
      )}
    </div>
  );
}

// ============================================================
// CALENDAR SCREEN
// ============================================================
function CalendarScreen({ appData, cycleCalc, currentMonth, setCurrentMonth, onSelectDay }) {
  const today = new Date();
  today.setHours(0,0,0,0);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startPadding = firstDay.getDay();
  const totalCells = Math.ceil((startPadding + lastDay.getDate()) / 7) * 7;

  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    const dayNum = i - startPadding + 1;
    const date = dayNum >= 1 && dayNum <= lastDay.getDate() ? new Date(year, month, dayNum) : null;
    cells.push(date);
  }

  const getEventsForDay = (date) => {
  if (!date) {
    return {
      sex: false,
      pill: false,
      symptom: false,
      note: false
    };
  }

  return {
    sex: appData.sexEvents?.some(e => isSameDay(e.date, date)) || false,
    pill: appData.emergencyPills?.some(e => isSameDay(e.date, date)) || false,
    symptom: appData.symptoms?.some(e => isSameDay(e.date, date)) || false,
    note: appData.notes?.some(e => isSameDay(e.date, date)) || false,
  };
};

  const prevMonth = () => setCurrentMonth(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentMonth(new Date(year, month + 1, 1));

  const lastPeriod = appData.periods?.[0]?.date || appData.lastPeriod;

  return (
    <div style={{ padding: "16px" }}>
      {/* Month nav */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        marginBottom: 16,
      }}>
        <button onClick={prevMonth} style={navBtn}>‹</button>
        <h3 style={{ color: "#fff", fontSize: 18, margin: 0 }}>
          {MONTHS_ES[month]} {year}
        </h3>
        <button onClick={nextMonth} style={navBtn}>›</button>
      </div>

      {/* Phase legend */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
        {Object.entries(CYCLE_PHASES).map(([key, val]) => (
          <div key={key} style={{
            display: "flex", alignItems: "center", gap: 4,
            background: "rgba(255,255,255,0.04)", borderRadius: 99,
            padding: "3px 8px",
          }}>
            <div style={{ width: 8, height: 8, borderRadius: "50%", background: val.color }} />
            <span style={{ color: "#94A3B8", fontSize: 10, fontFamily: "sans-serif" }}>{val.label}</span>
          </div>
        ))}
      </div>

      {/* Day headers */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", marginBottom: 6 }}>
        {DAYS_ES.map(d => (
          <div key={d} style={{ color: "#475569", fontSize: 11, textAlign: "center", fontFamily: "sans-serif", padding: "4px 0" }}>{d}</div>
        ))}
      </div>

      {/* Calendar grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 3 }}>
        {cells.map((date, i) => {
          if (!date) return <div key={i} />;
          const isToday = isSameDay(date, today);
          const phase = lastPeriod ? getDayPhase(date, lastPeriod, appData.cycleDuration, appData.periodDuration) : null;
          const phaseInfo = phase ? CYCLE_PHASES[phase] : null;
          const events = getEventsForDay(date) || {
  sex: false,
  pill: false,
  symptom: false,
  note: false
};
          const isPast = date < today;

          return (
            <button key={i} onClick={() => onSelectDay(date)} style={{
              background: phaseInfo ? `${phaseInfo.color}22` : "rgba(255,255,255,0.03)",
              border: isToday ? `2px solid #2563EB` : `1px solid ${phaseInfo ? phaseInfo.color + "44" : "rgba(255,255,255,0.06)"}`,
              borderRadius: 10, padding: "6px 4px", cursor: "pointer",
              display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
              minHeight: 52, transition: "all 0.15s",
              opacity: isPast && !isToday ? 0.75 : 1,
            }}>
              <span style={{
                color: isToday ? "#60A5FA" : phaseInfo ? phaseInfo.color : "#94A3B8",
                fontSize: 13, fontWeight: isToday ? "bold" : "normal",
                fontFamily: "sans-serif",
              }}>{date.getDate()}</span>
              <div style={{ display: "flex", gap: 2, flexWrap: "wrap", justifyContent: "center" }}>
                {events.sex && <span style={{ fontSize: 8 }}>❤️</span>}
                {events.pill && <span style={{ fontSize: 8 }}>💊</span>}
                {events.symptom && <span style={{ fontSize: 8 }}>⚠️</span>}
                {events.note && <span style={{ fontSize: 8 }}>📝</span>}
              </div>
            </button>
          );
        })}
      </div>

      {/* Today marker */}
      <div style={{ marginTop: 16, textAlign: "center" }}>
        <span style={{
          color: "#475569", fontSize: 12, fontFamily: "sans-serif",
        }}>
          Toca cualquier día para ver detalles
        </span>
      </div>
    </div>
  );
}

// ============================================================
// DAY SCREEN
// ============================================================
function DayScreen({ date, appData, cycleCalc, onBack, updateData }) {
  const lastPeriod = appData.periods?.[0]?.date || appData.lastPeriod;
  const phase = lastPeriod ? getDayPhase(date, lastPeriod, appData.cycleDuration, appData.periodDuration) : "follicular";
  const phaseInfo = CYCLE_PHASES[phase];
  const isToday = isSameDay(date, new Date());

  const dayCalc = calculateCycleData(lastPeriod, appData.cycleDuration, appData.periodDuration, appData.regularity);

  const dayEvents = {
    sex: appData.sexEvents?.filter(e => isSameDay(e.date, date)) || [],
    pills: appData.emergencyPills?.filter(e => isSameDay(e.date, date)) || [],
    symptoms: appData.symptoms?.filter(e => isSameDay(e.date, date)) || [],
    notes: appData.notes?.filter(e => isSameDay(e.date, date)) || [],
  };

  // Calculate day-specific probability
  const lastDate = new Date(lastPeriod);
  const targetDate = new Date(date);
  const diffDays = Math.floor((targetDate - lastDate) / (1000 * 60 * 60 * 24));
  const avgCycle = appData.cycleDuration || 28;
  const dayInCycle = ((diffDays % avgCycle) + avgCycle) % avgCycle + 1;
  const ovDay = avgCycle - 14;
  const fertS = ovDay - 5;
  const fertE = ovDay + 1;

  let dayProb = 0;
  if (dayInCycle >= fertS && dayInCycle < ovDay) {
    dayProb = Math.round(15 + (5 - (ovDay - dayInCycle)) * 5);
  } else if (dayInCycle === ovDay) {
    dayProb = 33;
  } else if (dayInCycle === ovDay + 1) {
    dayProb = 10;
  } else {
    dayProb = 2;
  }
  dayProb = Math.min(dayProb, 38);

  let dayProbLevel = "Muy baja"; let dayProbColor = "#34D399";
  if (dayProb <= 5) { dayProbLevel = "Muy baja"; dayProbColor = "#34D399"; }
  else if (dayProb <= 15) { dayProbLevel = "Baja"; dayProbColor = "#60A5FA"; }
  else if (dayProb <= 25) { dayProbLevel = "Moderada"; dayProbColor = "#FBBF24"; }
  else { dayProbLevel = "Alta"; dayProbColor = "#F97316"; }

  const [showSexForm, setShowSexForm] = useState(false);
  const [showSymptomForm, setShowSymptomForm] = useState(false);
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [showPeriodForm, setShowPeriodForm] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [selectedSymptoms, setSelectedSymptoms] = useState([]);
  const [sexProtection, setSexProtection] = useState("Con protección");

  const addSex = () => {
  const updated = {
    ...appData,
    sexEvents: [
      ...(appData.sexEvents || []),
      {
        id: Date.now(),
        date: formatLocalDate(date),
        protection: sexProtection,
        notes: ""
      }
    ]
  };

  updateData(updated);
  setShowSexForm(false);
};

  const addSymptoms = () => {
    const newSymps = selectedSymptoms.map(s => ({
  date: formatLocalDate(date),
  symptom: s
}));
    updateData({ ...appData, symptoms: [...(appData.symptoms || []), ...newSymps] });
    setShowSymptomForm(false);
    setSelectedSymptoms([]);
  };

  const addNote = () => {
    if (!noteText.trim()) return;
    updateData({
    ...appData,
    notes: [
      ...(appData.notes || []),
      {
        date: formatLocalDate(date),
        text: noteText
      }
    ]
  });

  setNoteText("");
  setShowNoteForm(false);
};

const addPeriod = () => {
  const updatedPeriods = [
    {
      date: formatLocalDate(date),
      duration: appData.periodDuration
    },
    ...(appData.periods || [])
  ];

  let avgCycle = appData.cycleDuration;

  if (updatedPeriods.length >= 2) {
    const diffs = [];

    for (let i = 0; i < updatedPeriods.length - 1; i++) {
      const d1 = new Date(updatedPeriods[i].date);
      const d2 = new Date(updatedPeriods[i + 1].date);

      diffs.push(
        Math.abs(
          Math.floor((d1 - d2) / (1000 * 60 * 60 * 24))
        )
      );
    }

    avgCycle =
      Math.round(
        diffs.reduce((a, b) => a + b, 0) / diffs.length
      );
  }

  updateData({
    ...appData,
    periods: updatedPeriods,
    cycleDuration: avgCycle,
    lastPeriod: formatLocalDate(date)
  });

  setShowPeriodForm(false);
};

  return (
    <div style={{ padding: "16px" }}>
      {/* Back */}
      <button onClick={onBack} style={{
        background: "transparent", border: "none", color: "#60A5FA",
        cursor: "pointer", fontSize: 14, marginBottom: 16, padding: 0,
        fontFamily: "sans-serif",
      }}>← Volver al calendario</button>

      {/* Date header */}
      <div style={{
        background: `${phaseInfo.color}22`, border: `1px solid ${phaseInfo.color}44`,
        borderRadius: 20, padding: "20px", marginBottom: 16,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
          <div>
            <p style={{ color: phaseInfo.color, fontSize: 11, margin: "0 0 4px", fontFamily: "sans-serif", letterSpacing: 1 }}>
              {DAYS_ES[date.getDay()].toUpperCase()} · DÍA {dayInCycle} DEL CICLO
            </p>
            <h2 style={{ color: "#fff", fontSize: 22, margin: "0 0 4px" }}>
              {date.getDate()} de {MONTHS_ES[date.getMonth()]}
            </h2>
            <p style={{ color: phaseInfo.color, fontSize: 14, margin: 0 }}>{phaseInfo.icon} Fase {phaseInfo.label}</p>
          </div>
          {isToday && (
            <span style={{
              background: "#2563EB", color: "#fff", borderRadius: 99,
              padding: "4px 10px", fontSize: 11, fontFamily: "sans-serif",
            }}>HOY</span>
          )}
        </div>
      </div>

      {/* Pregnancy probability */}
      <div style={{
        background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
        borderRadius: 16, padding: 16, marginBottom: 16,
      }}>
        <p style={{ color: "#94A3B8", fontSize: 11, margin: "0 0 12px", fontFamily: "sans-serif", letterSpacing: 1 }}>PROBABILIDAD ESTIMADA DE EMBARAZO</p>
        <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 8 }}>
          <span style={{ color: dayProbColor, fontSize: 36, fontWeight: "bold" }}>{dayProb}%</span>
          <div>
            <p style={{ color: dayProbColor, fontSize: 14, margin: 0 }}>{dayProbLevel}</p>
            <p style={{ color: "#475569", fontSize: 12, margin: 0, fontFamily: "sans-serif" }}>Confianza: {dayCalc.confidence}</p>
          </div>
        </div>
        {/* Bar */}
        <div style={{ background: "rgba(255,255,255,0.1)", borderRadius: 999, height: 8 }}>
          <div style={{
            width: `${(dayProb / 38) * 100}%`, height: "100%",
            borderRadius: 999, background: dayProbColor, transition: "width 0.4s",
          }} />
        </div>
        <p style={{ color: "#475569", fontSize: 12, margin: "10px 0 0", fontFamily: "sans-serif", lineHeight: 1.5 }}>
          {dayInCycle >= fertS && dayInCycle <= fertE
            ? "Esta fecha está dentro de la ventana fértil estimada según el historial registrado."
            : dayInCycle <= (appData.periodDuration || 5)
            ? "Durante la menstruación la probabilidad de embarazo es muy baja."
            : "Fuera de la ventana fértil, la probabilidad de embarazo es muy baja."}
        </p>
        <p style={{ color: "#334155", fontSize: 11, margin: "8px 0 0", fontFamily: "sans-serif" }}>
          ⚕️ Estimación orientativa basada en Wilcox et al., NEJM 1995
        </p>
      </div>

      {/* Events */}
      {(dayEvents.sex.length > 0 || dayEvents.pills.length > 0 || dayEvents.symptoms.length > 0 || dayEvents.notes.length > 0) && (
        <div style={{ marginBottom: 16 }}>
          <p style={{ color: "#94A3B8", fontSize: 11, margin: "0 0 10px", fontFamily: "sans-serif", letterSpacing: 1 }}>REGISTROS DEL DÍA</p>
          {dayEvents.sex.map((e, i) => (
            <EventChip key={i} icon="❤️" label={`Relación sexual — ${e.protection}`} color="#F87171" />
          ))}
          {dayEvents.pills.map((e, i) => (
            <EventChip key={i} icon="💊" label={`Pastilla emergencia${e.brand ? ` — ${e.brand}` : ""}`} color="#A78BFA" />
          ))}
          {dayEvents.symptoms.map((e, i) => (
            <EventChip key={i} icon="⚠️" label={`Síntoma: ${e.symptom}`} color="#FBBF24" />
          ))}
          {dayEvents.notes.map((e, i) => (
            <EventChip key={i} icon="📝" label={e.text} color="#60A5FA" />
          ))}
        </div>
      )}

      {/* Quick actions */}
      <p style={{ color: "#94A3B8", fontSize: 11, margin: "0 0 10px", fontFamily: "sans-serif", letterSpacing: 1 }}>AGREGAR REGISTRO</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
        <ActionBtn icon="🩸" label="Menstruación" onClick={() => setShowPeriodForm(!showPeriodForm)} />
        <ActionBtn icon="❤️" label="Relación sexual" onClick={() => setShowSexForm(!showSexForm)} />
        <ActionBtn icon="⚠️" label="Síntomas" onClick={() => setShowSymptomForm(!showSymptomForm)} />
        <ActionBtn icon="📝" label="Nota" onClick={() => setShowNoteForm(!showNoteForm)} />
      </div>

      {/* Forms */}
      {showPeriodForm && (
        <FormCard title="🩸 Registrar menstruación">
          <p style={{ color: "#94A3B8", fontSize: 13, fontFamily: "sans-serif", lineHeight: 1.5, marginBottom: 12 }}>
            ¿Confirmas que el {date.getDate()} de {MONTHS_ES[date.getMonth()]} fue el primer día de tu menstruación?
          </p>
          <p style={{ color: "#60A5FA", fontSize: 12, fontFamily: "sans-serif", marginBottom: 16 }}>
            Esto actualizará las predicciones automáticamente.
          </p>
          <button onClick={addPeriod} style={{...btnPrimary,width:"100%"}}>✓ Confirmar inicio de menstruación</button>
        </FormCard>
      )}

      {showSexForm && (
        <FormCard title="❤️ Registrar relación sexual">
          <select value={sexProtection} onChange={e=>setSexProtection(e.target.value)} style={{...inputStyle,marginBottom:12}}>
            <option>Con protección</option>
            <option>Sin protección</option>
            <option>Preservativo</option>
            <option>Pastillas anticonceptivas</option>
          </select>
          <button onClick={addSex} style={{...btnPrimary,width:"100%"}}>Guardar</button>
        </FormCard>
      )}

      {showSymptomForm && (
        <FormCard title="⚠️ Registrar síntomas">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            {SYMPTOMS_LIST.map(s => (
              <button key={s} onClick={() => {
                setSelectedSymptoms(prev => prev.includes(s) ? prev.filter(x=>x!==s) : [...prev, s]);
              }} style={{
                background: selectedSymptoms.includes(s) ? "rgba(37,99,235,0.2)" : "rgba(255,255,255,0.05)",
                border: `1px solid ${selectedSymptoms.includes(s) ? "#2563EB" : "rgba(255,255,255,0.1)"}`,
                borderRadius: 99, padding: "6px 12px", cursor: "pointer",
                color: selectedSymptoms.includes(s) ? "#60A5FA" : "#94A3B8",
                fontSize: 13, fontFamily: "sans-serif",
              }}>{s}</button>
            ))}
          </div>
          <button onClick={addSymptoms} style={{...btnPrimary,width:"100%"}}
            disabled={selectedSymptoms.length === 0}>Guardar síntomas</button>
        </FormCard>
      )}

      {showNoteForm && (
        <FormCard title="📝 Agregar nota">
          <textarea value={noteText} onChange={e=>setNoteText(e.target.value)}
            placeholder="Escribe tu nota aquí..."
            style={{...inputStyle, minHeight: 80, resize: "vertical", marginBottom: 12}} />
          <button onClick={addNote} style={{...btnPrimary,width:"100%"}}>Guardar nota</button>
        </FormCard>
      )}
    </div>
  );
}

function EventChip({ icon, label, color }) {
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 8,
      background: `${color}15`, border: `1px solid ${color}33`,
      borderRadius: 10, padding: "8px 12px", marginBottom: 8,
    }}>
      <span style={{ fontSize: 14 }}>{icon}</span>
      <span style={{ color: "#CBD5E1", fontSize: 13, fontFamily: "sans-serif" }}>{label}</span>
    </div>
  );
}

function ActionBtn({ icon, label, onClick }) {
  return (
    <button onClick={onClick} style={{
      background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
      borderRadius: 14, padding: "14px 12px", cursor: "pointer",
      display: "flex", alignItems: "center", gap: 10,
      transition: "all 0.2s",
    }}>
      <span style={{ fontSize: 18 }}>{icon}</span>
      <span style={{ color: "#CBD5E1", fontSize: 13, fontFamily: "sans-serif" }}>{label}</span>
    </button>
  );
}

function FormCard({ title, children }) {
  return (
    <div style={{
      background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
      borderRadius: 16, padding: 16, marginBottom: 16,
    }}>
      <p style={{ color: "#fff", fontSize: 15, margin: "0 0 14px" }}>{title}</p>
      {children}
    </div>
  );
}

// ============================================================
// REGISTER MODAL
// ============================================================
function RegisterModal({ appData, updateData, onClose }) {
  const [type, setType] = useState(null);
  const [form, setForm] = useState({
    date: new Date().toISOString().split("T")[0],
    protection: "Con protección",
    symptom: [],
    note: "",
    pillBrand: "",
    pillHours: "",
    treatmentName: "",
    treatmentStart: "",
    treatmentEnd: "",
    treatmentDesc: "",
  });

  const save = () => {
    let updated = { ...appData };
    if (type === "sex") {
      updated.sexEvents = [...(updated.sexEvents || []), { date: form.date, protection: form.protection, notes: "" }];
    } else if (type === "symptom") {
      const newS = form.symptom.map(s => ({ date: form.date, symptom: s }));
      updated.symptoms = [...(updated.symptoms || []), ...newS];
    } else if (type === "note") {
      updated.notes = [...(updated.notes || []), { date: form.date, text: form.note }];
    } else if (type === "pill") {
      updated.emergencyPills = [...(updated.emergencyPills || []), { date: form.date, brand: form.pillBrand, hours: form.pillHours }];
    } else if (type === "period") {
      updated.periods = [{ date: form.date, duration: appData.periodDuration }, ...(updated.periods || [])];
      updated.lastPeriod = form.date;
    } else if (type === "treatment") {
      updated.treatments = [...(updated.treatments || []), { name: form.treatmentName, start: form.treatmentStart, end: form.treatmentEnd, description: form.treatmentDesc }];
    }
    updateData(updated);
  };

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 500,
      display: "flex", alignItems: "flex-end", justifyContent: "center",
    }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div style={{
        background: "#1E293B", borderRadius: "20px 20px 0 0",
        width: "100%", maxWidth: 430, padding: 20, maxHeight: "80vh", overflowY: "auto",
        border: "1px solid rgba(255,255,255,0.1)",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 20 }}>
          <h3 style={{ color: "#fff", margin: 0, fontSize: 18 }}>
            {type ? "Registrar " + {sex:"relación sexual",symptom:"síntoma",note:"nota",pill:"pastilla emergencia",period:"menstruación",treatment:"tratamiento"}[type] : "¿Qué deseas registrar?"}
          </h3>
          <button onClick={onClose} style={{ background:"transparent", border:"none", color:"#94A3B8", cursor:"pointer", fontSize:20 }}>×</button>
        </div>

        {!type && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {[
              {id:"period", icon:"🩸", label:"Menstruación"},
              {id:"sex", icon:"❤️", label:"Relación sexual"},
              {id:"symptom", icon:"⚠️", label:"Síntoma"},
              {id:"pill", icon:"💊", label:"Pastilla emergencia"},
              {id:"treatment", icon:"💉", label:"Tratamiento"},
              {id:"note", icon:"📝", label:"Nota"},
            ].map(t => (
              <button key={t.id} onClick={() => setType(t.id)} style={{
                background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 14, padding: 16, cursor: "pointer",
                display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
              }}>
                <span style={{ fontSize: 24 }}>{t.icon}</span>
                <span style={{ color: "#CBD5E1", fontSize: 13, fontFamily: "sans-serif" }}>{t.label}</span>
              </button>
            ))}
          </div>
        )}

        {type && (
          <div>
            <input type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})}
              max={new Date().toISOString().split("T")[0]} style={{...inputStyle,marginBottom:12}} />

            {type === "sex" && (
              <select value={form.protection} onChange={e=>setForm({...form,protection:e.target.value})} style={{...inputStyle,marginBottom:12}}>
                <option>Con protección</option>
                <option>Sin protección</option>
                <option>Preservativo</option>
              </select>
            )}
            {type === "symptom" && (
              <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginBottom:12 }}>
                {SYMPTOMS_LIST.map(s => (
                  <button key={s} onClick={() => setForm(prev => ({
                    ...prev, symptom: prev.symptom.includes(s) ? prev.symptom.filter(x=>x!==s) : [...prev.symptom, s]
                  }))} style={{
                    background: form.symptom.includes(s) ? "rgba(37,99,235,0.2)" : "rgba(255,255,255,0.05)",
                    border: `1px solid ${form.symptom.includes(s) ? "#2563EB" : "rgba(255,255,255,0.1)"}`,
                    borderRadius: 99, padding: "6px 12px", cursor: "pointer",
                    color: form.symptom.includes(s) ? "#60A5FA" : "#94A3B8", fontSize: 13, fontFamily:"sans-serif",
                  }}>{s}</button>
                ))}
              </div>
            )}
            {type === "note" && (
              <textarea value={form.note} onChange={e=>setForm({...form,note:e.target.value})}
                placeholder="Tu nota..." style={{...inputStyle, minHeight:80, resize:"vertical", marginBottom:12}} />
            )}
            {type === "pill" && (
              <>
                <input type="text" value={form.pillBrand} onChange={e=>setForm({...form,pillBrand:e.target.value})} placeholder="Marca (ej: Postinor)" style={{...inputStyle,marginBottom:12}} />
                <input type="number" value={form.pillHours} onChange={e=>setForm({...form,pillHours:e.target.value})} placeholder="Horas después de la relación" style={{...inputStyle,marginBottom:12}} />
              </>
            )}
            {type === "treatment" && (
              <>
                <input type="text" value={form.treatmentName} onChange={e=>setForm({...form,treatmentName:e.target.value})} placeholder="Nombre del tratamiento" style={{...inputStyle,marginBottom:12}} />
                <input type="date" value={form.treatmentStart} onChange={e=>setForm({...form,treatmentStart:e.target.value})} style={{...inputStyle,marginBottom:12}} />
                <input type="date" value={form.treatmentEnd} onChange={e=>setForm({...form,treatmentEnd:e.target.value})} style={{...inputStyle,marginBottom:12}} />
                <input type="text" value={form.treatmentDesc} onChange={e=>setForm({...form,treatmentDesc:e.target.value})} placeholder="Descripción" style={{...inputStyle,marginBottom:12}} />
              </>
            )}

            <div style={{ display:"flex", gap:10 }}>
              <button onClick={() => setType(null)} style={{...btnSecondary, flex:1}}>← Atrás</button>
              <button onClick={save} style={{...btnPrimary, flex:2}}>Guardar</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// STATS SCREEN
// ============================================================
function StatsScreen({ appData, cycleCalc }) {
  const periods = appData.periods || [];
  const sexEvents = appData.sexEvents || [];
  const symptoms = appData.symptoms || [];

  const avgCycle = appData.cycleDuration || 28;
  const avgPeriod = appData.periodDuration || 5;

  // Symptom frequency
  const symptomFreq = {};
  symptoms.forEach(s => { symptomFreq[s.symptom] = (symptomFreq[s.symptom] || 0) + 1; });
  const topSymptoms = Object.entries(symptomFreq).sort((a,b)=>b[1]-a[1]).slice(0,5);

  return (
    <div style={{ padding: "16px" }}>
      <h2 style={{ color: "#fff", fontSize: 20, marginBottom: 20 }}>📊 Estadísticas</h2>

      {/* Summary cards */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 20 }}>
        <StatCard label="Ciclo promedio" value={`${avgCycle} días`} icon="🔄" color="#60A5FA" />
        <StatCard label="Duración menstruación" value={`${avgPeriod} días`} icon="🩸" color="#F87171" />
        <StatCard label="Regularidad" value={appData.regularity || "Regular"} icon="📊" color="#34D399" />
        <StatCard label="Ciclos registrados" value={periods.length} icon="📅" color="#A78BFA" />
        <StatCard label="Relaciones registradas" value={sexEvents.length} icon="❤️" color="#F97316" />
        <StatCard label="Síntomas registrados" value={symptoms.length} icon="⚠️" color="#FBBF24" />
      </div>

      {/* Cycle prediction explanation */}
      <div style={{
        background: "rgba(37,99,235,0.1)", border: "1px solid rgba(37,99,235,0.3)",
        borderRadius: 16, padding: 16, marginBottom: 16,
      }}>
        <p style={{ color: "#60A5FA", fontSize: 13, margin: "0 0 8px", fontWeight: "bold" }}>
          📋 Cómo se calculan las predicciones
        </p>
        <p style={{ color: "#94A3B8", fontSize: 13, fontFamily: "sans-serif", lineHeight: 1.6, margin: 0 }}>
          La ovulación se estima 14 días antes de la próxima menstruación (método Ogino-Knaus). La ventana fértil incluye los 5 días anteriores a la ovulación más el día de ovulación (Wilcox et al., NEJM 1995). Las probabilidades se basan en datos de fertilidad de ciclos naturales.
        </p>
      </div>

      {/* Symptom chart */}
      {topSymptoms.length > 0 && (
        <div style={{
          background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: 16, padding: 16, marginBottom: 16,
        }}>
          <p style={{ color: "#94A3B8", fontSize: 11, margin: "0 0 14px", fontFamily: "sans-serif", letterSpacing: 1 }}>SÍNTOMAS MÁS FRECUENTES</p>
          {topSymptoms.map(([symptom, count]) => {
            const maxCount = topSymptoms[0][1];
            return (
              <div key={symptom} style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <span style={{ color: "#CBD5E1", fontSize: 13, fontFamily: "sans-serif" }}>{symptom}</span>
                  <span style={{ color: "#60A5FA", fontSize: 13, fontFamily: "sans-serif" }}>{count}x</span>
                </div>
                <div style={{ background: "rgba(255,255,255,0.1)", borderRadius: 999, height: 6 }}>
                  <div style={{
                    width: `${(count/maxCount)*100}%`, height: "100%",
                    borderRadius: 999, background: "#2563EB",
                  }} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Periods history */}
      {periods.length > 0 && (
        <div style={{
          background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: 16, padding: 16, marginBottom: 16,
        }}>
          <p style={{ color: "#94A3B8", fontSize: 11, margin: "0 0 14px", fontFamily: "sans-serif", letterSpacing: 1 }}>HISTORIAL DE MENSTRUACIONES</p>
          {periods.slice(0,5).map((p, i) => (
            <div key={i} style={{
              display: "flex", justifyContent: "space-between", alignItems: "center",
              padding: "8px 0", borderBottom: i < periods.length - 1 ? "1px solid rgba(255,255,255,0.06)" : "none",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 16 }}>🩸</span>
                <span style={{ color: "#CBD5E1", fontSize: 13, fontFamily: "sans-serif" }}>{formatDate(p.date, true)}</span>
              </div>
              <span style={{ color: "#475569", fontSize: 12, fontFamily: "sans-serif" }}>{p.duration || avgPeriod} días</span>
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {periods.length === 0 && symptoms.length === 0 && sexEvents.length === 0 && (
        <div style={{ textAlign: "center", padding: "40px 20px" }}>
          <p style={{ fontSize: 40, marginBottom: 12 }}>📊</p>
          <p style={{ color: "#475569", fontFamily: "sans-serif", lineHeight: 1.6 }}>
            Registra menstruaciones, síntomas y eventos para ver estadísticas detalladas aquí.
          </p>
        </div>
      )}

      <div style={{
        background: "rgba(15,23,42,0.5)", border: "1px solid rgba(255,255,255,0.06)",
        borderRadius: 12, padding: "12px 16px",
      }}>
        <p style={{ color: "#334155", fontSize: 11, margin: 0, fontFamily: "sans-serif", lineHeight: 1.6, textAlign: "center" }}>
          ⚕️ Estas estadísticas son orientativas. No constituyen diagnóstico médico.
        </p>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon, color }) {
  return (
    <div style={{
      background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
      borderRadius: 16, padding: "14px 14px",
    }}>
      <span style={{ fontSize: 20 }}>{icon}</span>
      <p style={{ color: "#94A3B8", fontSize: 11, margin: "6px 0 4px", fontFamily: "sans-serif" }}>{label}</p>
      <p style={{ color, fontSize: 15, fontWeight: "bold", margin: 0 }}>{value}</p>
    </div>
  );
}

// ============================================================
// SETTINGS SCREEN
// ============================================================
function SettingsScreen({
  appData,
  updateData,
  onReset,
  exportData,
  importData
}) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    cycleDuration: appData.cycleDuration || 28,
    periodDuration: appData.periodDuration || 5,
    regularity: appData.regularity || "Regulares",
    contraceptive: appData.contraceptive || "Ninguno",
  });

  const saveSettings = () => {
    updateData({ ...appData, ...form });
    setEditing(false);
  };

  return (
    <div style={{ padding: "16px" }}>
      <h2 style={{ color: "#fff", fontSize: 20, marginBottom: 20 }}>⚙️ Configuración</h2>

      <div style={{
        background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
        borderRadius: 16, padding: 16, marginBottom: 16,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
          <p style={{ color: "#fff", fontSize: 15, margin: 0 }}>Datos del ciclo</p>
          <button onClick={() => setEditing(!editing)} style={{
            background: "transparent", border: "1px solid rgba(37,99,235,0.5)",
            borderRadius: 99, padding: "4px 12px", cursor: "pointer", color: "#60A5FA", fontSize: 12, fontFamily: "sans-serif",
          }}>{editing ? "Cancelar" : "Editar"}</button>
        </div>

        {editing ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <label style={{ color: "#94A3B8", fontSize: 12, fontFamily: "sans-serif", display: "block", marginBottom: 4 }}>Duración del ciclo (días)</label>
              <input type="number" value={form.cycleDuration} min="15" max="60"
                onChange={e=>setForm({...form,cycleDuration:parseInt(e.target.value)})} style={inputStyle} />
            </div>
            <div>
              <label style={{ color: "#94A3B8", fontSize: 12, fontFamily: "sans-serif", display: "block", marginBottom: 4 }}>Duración menstruación (días)</label>
              <input type="number" value={form.periodDuration} min="1" max="15"
                onChange={e=>setForm({...form,periodDuration:parseInt(e.target.value)})} style={inputStyle} />
            </div>
            <div>
              <label style={{ color: "#94A3B8", fontSize: 12, fontFamily: "sans-serif", display: "block", marginBottom: 4 }}>Regularidad</label>
              <select value={form.regularity} onChange={e=>setForm({...form,regularity:e.target.value})} style={inputStyle}>
                {["Muy regulares","Regulares","Algo irregulares","Muy irregulares","No lo sé"].map(o=>(
                  <option key={o}>{o}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ color: "#94A3B8", fontSize: 12, fontFamily: "sans-serif", display: "block", marginBottom: 4 }}>Método anticonceptivo</label>
              <select value={form.contraceptive} onChange={e=>setForm({...form,contraceptive:e.target.value})} style={inputStyle}>
                {CONTRACEPTIVE_LIST.map(o=><option key={o}>{o}</option>)}
              </select>
            </div>
            <button onClick={saveSettings} style={{...btnPrimary,width:"100%"}}>Guardar cambios</button>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.08)",
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
      }}>

        <p style={{
          color: "#fff",
          fontSize: 15,
          marginBottom: 16
        }}>
          💾 Respaldo de datos
        </p>

        <button
          onClick={exportData}
          style={{
            ...btnPrimary,
            width: "100%",
            marginBottom: 12
          }}
        >
          📤 Exportar respaldo
        </button>

        <label
          style={{
            display: "block",
            width: "100%",
            textAlign: "center",
            padding: 12,
            borderRadius: 12,
            background: "rgba(255,255,255,0.06)",
            color: "#fff",
            cursor: "pointer"
          }}
        >
          📥 Importar respaldo

          <input
            type="file"
            accept=".json"
            onChange={importData}
            style={{ display: "none" }}
          />
        </label>

      </div>
            {[
              ["🔄 Duración del ciclo", `${appData.cycleDuration || 28} días`],
              ["🩸 Duración menstruación", `${appData.periodDuration || 5} días`],
              ["📊 Regularidad", appData.regularity || "Regulares"],
              ["🛡️ Anticonceptivo", appData.contraceptive || "No especificado"],
              ["🏥 Condiciones", appData.conditions?.join(", ") || "Ninguna"],
            ].map(([k,v]) => (
              <div key={k} style={{
                display: "flex", justifyContent: "space-between",
                padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,0.06)",
              }}>
                <span style={{ color: "#94A3B8", fontSize: 13, fontFamily: "sans-serif" }}>{k}</span>
                <span style={{ color: "#CBD5E1", fontSize: 13, fontFamily: "sans-serif" }}>{v}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Medical references */}
      <div style={{
        background: "rgba(37,99,235,0.08)", border: "1px solid rgba(37,99,235,0.2)",
        borderRadius: 16, padding: 16, marginBottom: 16,
      }}>
        <p style={{ color: "#60A5FA", fontSize: 14, margin: "0 0 10px" }}>📚 Referencias médicas</p>
        {[
          "Organización Mundial de la Salud (OMS)",
          "American College of Obstetricians and Gynecologists (ACOG)",
          "National Health Service (NHS)",
          "Mayo Clinic",
          "Wilcox et al., NEJM 1995 — Fertilidad y ventana fértil",
          "Método Ogino-Knaus — Estimación de ovulación",
        ].map((ref, i) => (
          <p key={i} style={{ color: "#475569", fontSize: 12, fontFamily: "sans-serif", margin: "0 0 6px", lineHeight: 1.5 }}>
            · {ref}
          </p>
        ))}
      </div>

      {/* Disclaimer */}
      <div style={{
        background: "rgba(248,113,113,0.08)", border: "1px solid rgba(248,113,113,0.2)",
        borderRadius: 16, padding: 16, marginBottom: 16,
      }}>
        <p style={{ color: "#F87171", fontSize: 13, margin: "0 0 8px" }}>⚕️ Aviso médico importante</p>
        <p style={{ color: "#94A3B8", fontSize: 12, fontFamily: "sans-serif", lineHeight: 1.6, margin: 0 }}>
          Calendar Luis proporciona estimaciones basadas en información registrada y referencias médicas reconocidas. Las predicciones son orientativas y no sustituyen la consulta médica profesional. Siempre consulta con tu médico o ginecólogo para decisiones relacionadas con tu salud reproductiva.
        </p>
      </div>

      {/* Reset */}
      <button onClick={() => {
        if (window.confirm("¿Segura? Se eliminarán todos los datos guardados.")) onReset();
      }} style={{
        width: "100%", background: "rgba(248,113,113,0.1)",
        border: "1px solid rgba(248,113,113,0.3)",
        borderRadius: 12, padding: "12px", cursor: "pointer", color: "#F87171",
        fontSize: 14, fontFamily: "sans-serif",
      }}>
        🗑️ Eliminar todos los datos
      </button>
    </div>
  );
}

// ============================================================
// SHARED STYLES
// ============================================================
const btnPrimary = {
  background: "linear-gradient(135deg, #2563EB, #3B82F6)",
  border: "none", borderRadius: 14, padding: "14px 20px",
  color: "#fff", fontSize: 15, cursor: "pointer", fontFamily: "'Georgia', serif",
  transition: "all 0.2s", width: "100%",
};
const btnSecondary = {
  background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.15)",
  borderRadius: 14, padding: "12px 20px", color: "#94A3B8",
  fontSize: 14, cursor: "pointer", fontFamily: "'Georgia', serif",
};
const inputStyle = {
  width: "100%", background: "rgba(255,255,255,0.06)",
  border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12,
  padding: "12px 14px", color: "#fff", fontSize: 14,
  fontFamily: "'Georgia', serif", boxSizing: "border-box",
  outline: "none",
};
const optionGrid = {
  display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 4,
};
const listOptionBtn = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
  padding: "12px 16px", borderRadius: 12, cursor: "pointer",
  border: "1px solid", fontFamily: "'Georgia', serif", transition: "all 0.2s",
};
const hintText = {
  color: "#475569", fontSize: 12, fontFamily: "sans-serif",
  lineHeight: 1.5, marginTop: 10, marginBottom: 0,
};
const navBtn = {
  background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 10, width: 36, height: 36, cursor: "pointer", color: "#fff",
  fontSize: 18, display: "flex", alignItems: "center", justifyContent: "center",
};

export default App;
