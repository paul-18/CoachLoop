'use client';
import { ChoiceChips } from "./choice-chips";
import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { copyText, countLabel, formatDate } from './shared';
import { ActivityTypePicker } from "./list-picker";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { type CardioEntry, type TrainingState, type WaistEntry, localDate, uid } from '../domain/training-types';
import { readDecimalEntry } from '../domain/decimal-entry';
import { useLocalDay } from '../pwa/use-local-day';
import { distanceText, inMetres, hasDoneWork, totalTimeText } from '../domain/completion';
import { performedDuration, performedDistance, workoutLiftingVolume, strengthRecords, convertWeight } from '../domain/training-metrics';
import { activityRows, activityTotals, joinHyroxRuns, readableNumber as num, validMeasurementDate } from '../domain/training-workflow';
const labels:Record<string,string>={run:'Runs',ruck:'Rucks',bike:'Bike',row:'Row',swim:'Swim',water_polo:'Water polo',circuit:'Circuits',mobility:'Mobility',walk:'Walks',hike:'Hikes',force:'Sled / FORCE',soccer:'Soccer',grappling:'Grappling',yoga:'Yoga',other:'Other'};

function ActivityHistoryContent({state,onChangeActivityType}:{state:TrainingState;onChangeActivityType:(workoutId:string,activityId:string,type:CardioEntry['activityType'])=>void}) {
 const today = useLocalDay();
 const [picked,setPicked]=useState<string|null>(null); const [range,setRange]=useState<'30'|'90'|'all'>('30'); const [limit,setLimit]=useState(20);
 const counts=new Map<string,number>();for(const row of joinHyroxRuns(activityRows(state,undefined,'',today)))counts.set(row.activity.activityType,(counts.get(row.activity.activityType)??0)+1);
 const kinds=[...counts.keys()].sort((a,b)=>counts.get(b)!-counts.get(a)!);
 const type=picked&&counts.has(picked)?picked:kinds[0]??'run';
 const since=new Date(`${today}T12:00:00`);since.setDate(since.getDate()-Number(range)+1);
 const rows=activityRows(state,type,range==='all'?'':localDate(since),today); const totals=activityTotals(rows); const listed=joinHyroxRuns(rows);
 const formatDist = (km: number) => distanceText(km, inMetres(type as CardioEntry['activityType']));
 const ruckUnit = state.settings.defaultUnit;
 const ruckLoadDist = ruckUnit === 'lb' ? totals.ruckKgKm * 2.2046226218 : totals.ruckKgKm;
 // Weekly totals are volume, not speed or fitness estimates.
 const weekly=Array.from({length:4},(_,i)=>{const end=new Date(`${today}T12:00:00`);end.setDate(end.getDate()-(3-i)*7);const start=new Date(end);start.setDate(start.getDate()-6);return {label:`${localDate(start).slice(5)}–${localDate(end).slice(5)}`,minutes:activityTotals(activityRows(state,type,localDate(start),localDate(end))).minutes};});
 const max=Math.max(1,...weekly.map(w=>w.minutes));
 const correctCategory=(workoutId:string,activityId:string,next:CardioEntry['activityType'])=>{
  onChangeActivityType(workoutId,activityId,next);
  setPicked(next);
  setLimit(20);
  toast.success(`Moved to ${labels[next]}`);
 };
 return <div className="feature-panel">{kinds.length>1&&<ChoiceChips label="Activity" value={type} options={kinds.map(k=>[k,labels[k]] as const)} onChange={value=>{setPicked(value);setLimit(20);}}/>}<ChoiceChips label="Period" value={range} options={[["30","30 days"],["90","90 days"],["all","All"]]} onChange={value=>{setRange(value);setLimit(20);}}/><p className="feature-note">{[countLabel(new Set(rows.map(r=>r.workout.id)).size, "session"), totals.minutesIncomplete ? "time not fully recorded" : totals.minutes > 0 ? totalTimeText(totals.minutes, 2) : null, totals.distanceIncomplete ? "distance not fully recorded" : totals.distance > 0 ? formatDist(totals.distance) : null, type==='ruck' && totals.ruckKgKm > 0 ? `${num(ruckLoadDist)} ${ruckUnit}·km pack load × distance` : null, (type==='run'||type==='ruck') && totals.ascent > 0 ? `${num(totals.ascent)} m ascent` : null].filter(Boolean).join(" · ")}</p><details className="feature-details"><summary><span>Weekly time · last 28 days</span><ChevronDown size={16}/></summary><div className="feature-bars">{weekly.map(w=><div key={w.label}><span>{w.label}</span><i style={{width:`${Math.max(1,w.minutes/max*100)}%`}}/><strong>{num(w.minutes)} min</strong></div>)}</div></details>{listed.slice(0,limit).map(({workout:w,activity:a})=><details className="feature-details" key={a.id}><summary><span>{formatDate(w.date)} · {a.name}<small>{performedDuration(a)!==null?`${num(performedDuration(a)!)} min`:'Time not recorded'}{performedDistance(a)!==null?` · ${formatDist(performedDistance(a)!)}`:''}</small></span><ChevronDown/></summary><p>{w.name}{w.hyrox?' · running only; times include the way to each station':''}</p>{!w.hyrox&&<ActivityTypePicker label={`Category for ${a.name}`} value={a.activityType} onChange={next=>correctCategory(w.id,a.id,next)} />}{a.pace&&<p>Pace: {a.pace}</p>}{a.averageHr!==null&&<p>Average HR: {a.averageHr} bpm</p>}{a.elevationM!==null&&<p>Total ascent: {num(a.elevationM)} m</p>}{a.ruckLoad!==null&&<p>Pack: {a.ruckLoad} {a.ruckLoadUnit}</p>}{a.intensity&&<p>{a.intensity}</p>}{a.intervals&&<p>{a.intervals}</p>}{a.notes&&<p>Your notes: {a.notes}</p>}</details>)}{!rows.length&&<p className="feature-note">No completed {labels[type].toLowerCase()} in this period.</p>}{listed.length>limit&&<Button variant="outline" onClick={()=>setLimit(limit+20)}>Show more</Button>}</div>;
}

export function WaistTracking({state,onSave,demoActive=false}:{state:TrainingState;onSave:(entry:WaistEntry,replaceId?:string)=>void;demoActive?:boolean}){
 const today = useLocalDay();
 const demoActiveRef = useRef(demoActive);
 useEffect(() => { demoActiveRef.current = demoActive; }, [demoActive]);
 const [open,setOpen]=useState(false);const [editingId,setEditingId]=useState<string|null>(null);const [date,setDate]=useState(today);const [value,setValue]=useState('');const [unit,setUnit]=useState('cm');const [error,setError]=useState('');
 const entries=(state.waistEntries??[]).filter(e=>!e.deletedAt&&e.date<=today).sort((a,b)=>b.date.localeCompare(a.date));
 const latest=entries[0];
 const edit=(d:string,cm?:number,id?:string)=>{setEditingId(id??null);setDate(d);setValue(cm?String(numRaw(unit==='in'?cm/2.54:cm)):'');setError('');setOpen(true);};
 const typed=()=>{const entry=readDecimalEntry(value,unit as 'cm'|'in');return entry.ok&&entry.value!==null?entry.value:NaN;};
 const save=()=>{const n=typed();const cm=unit==='in'?n*2.54:n;if(!Number.isFinite(n)||n<=0||cm>500||!validMeasurementDate(date)||date>today){const msg='Enter a realistic waist measurement up to 500 cm and a valid date up to today';setError(msg);return toast.error(msg);}const existing=(state.waistEntries??[]).find(e=>e.date===date&&!e.deletedAt);onSave({id:existing?.id??editingId??uid('waist'),date,cm,updatedAt:new Date().toISOString()},editingId??undefined);setEditingId(null);setError('');setOpen(false);toast.success('Waist measurement saved');};
 return <details className="page-disclosure"><summary><span>Waist measurements<small>{latest?`${unit==='in'?num(latest.cm/2.54):num(latest.cm)} ${unit} · ${formatDate(latest.date)}`:'Optional · track alongside bodyweight'}</small></span><ChevronDown/></summary><div className="feature-panel"><Button variant="outline" onClick={()=>{const todayEntry=entries.find(e=>e.date===today);edit(today,todayEntry?.cm,todayEntry?.id);}}>Log waist</Button><p className="feature-note">Use the same measuring position and conditions each time. One entry per date; re-logging corrects it.</p>{entries.length>1&&<p>Change from first logged entry: {num(unit==='in'?(entries[0].cm-entries[entries.length-1].cm)/2.54:entries[0].cm-entries[entries.length-1].cm)} {unit}</p>}{entries.map(e=>{const shown=unit==='in'?num(e.cm/2.54):num(e.cm);return <div key={e.id} className="feature-measurement"><span>{formatDate(e.date)}<strong>{shown} {unit}</strong></span><Button variant="ghost" onClick={()=>edit(e.date,e.cm,e.id)}>Edit</Button><Button variant="ghost" onClick={()=>{const wasDemo=demoActiveRef.current;onSave({...e,deletedAt:new Date().toISOString(),updatedAt:new Date().toISOString()});const toastId=toast('Measurement removed',{action:{label:'Undo',onClick:()=>{toast.dismiss(toastId);if(demoActiveRef.current!==wasDemo)return;const hasNewer=(state.waistEntries??[]).some(item=>!item.deletedAt&&item.date===e.date&&item.id!==e.id);if(hasNewer){toast.info(`Kept the newer waist entry for ${formatDate(e.date)}`);return;}onSave({...e,deletedAt:undefined,updatedAt:new Date().toISOString()});}}});}}>Remove</Button></div>;})}</div><Dialog open={open} onOpenChange={(nextOpen)=>{setOpen(nextOpen);if(!nextOpen){setEditingId(null);setError('');}}}><DialogContent onOpenAutoFocus={(event)=>event.preventDefault()} className="border-white/10 bg-[#151713] text-white"><DialogHeader><DialogTitle>{editingId?"Edit waist":"Log waist"}</DialogTitle><DialogDescription>Saved with your training data and backups.</DialogDescription></DialogHeader><label className="field-label">Date<Input type="date" value={date} max={today} onChange={e=>{setDate(e.target.value);setError('');}}/></label><div className="feature-fields"><label className="field-label">Measurement<Input inputMode="decimal" value={value} onChange={e=>{setValue(e.target.value);setError('');}}/></label><ChoiceChips label="Unit" value={unit as 'cm'|'in'} options={[['cm','cm'],['in','inches']]} onChange={next=>{const n=typed();if(n>0)setValue(String(numRaw(next==='in'?n/2.54:n*2.54)));setUnit(next);}} /></div>{error&&<p role="alert" className="text-sm text-red-200">{error}</p>}<DialogFooter><Button variant="outline" onClick={()=>{setOpen(false);setEditingId(null);setError('');}}>Cancel</Button><Button onClick={save} className="bg-[var(--lime)] text-black">Save measurement</Button></DialogFooter></DialogContent></Dialog></details>;
}
const numRaw=(n:number)=>Number(n.toFixed(2));

export function MonthlyReviewContent({state,month:selectedMonth}:{state:TrainingState;month:string}){
 const today = useLocalDay();
 const [manualCopy,setManualCopy]=useState(false);
 const workouts=state.workouts.filter(w=>w.status==='completed'&&w.date.startsWith(selectedMonth)&&w.date<=today&&hasDoneWork(w));
 const filtered={...state,workouts};
 const records=[...strengthRecords(filtered,state.settings.defaultUnit).entries()];
 const rows=activityRows(filtered);const types=[...new Set(rows.map(r=>r.activity.activityType))];
 const weights=state.bodyweightEntries.filter(e=>e.date.startsWith(selectedMonth)&&e.date<=today).sort((a,b)=>a.date.localeCompare(b.date));
 const waists=(state.waistEntries??[]).filter(e=>!e.deletedAt&&e.date.startsWith(selectedMonth)&&e.date<=today).sort((a,b)=>a.date.localeCompare(b.date));
 const days=new Set(workouts.map(w=>w.date)).size;
 const sets=workouts.flatMap(w=>w.exercises.flatMap(e=>e.sets.filter(s=>s.completed&&!s.skipped&&!s.warmup))).length;
 const volume=num(workouts.reduce((sum,w)=>sum+workoutLiftingVolume(w,state.settings.defaultUnit).volume,0));
 const activities=types.map(type=>({type,totals:activityTotals(rows.filter(r=>r.activity.activityType===type))}));
 const bodyweight=weights.length===1?`${num(convertWeight(weights[0].weight,weights[0].unit,state.settings.defaultUnit))} ${state.settings.defaultUnit}`:weights.length>1?`${num(convertWeight(weights[0].weight,weights[0].unit,state.settings.defaultUnit))} → ${num(convertWeight(weights.at(-1)!.weight,weights.at(-1)!.unit,state.settings.defaultUnit))} ${state.settings.defaultUnit}`:null;
 const bodyweightCountLabel=`${weights.length} measurement${weights.length===1?"":"s"}`;
 const waistSummary=waists.length===1?`${num(waists[0].cm)} cm`:waists.length>1?`${num(waists[0].cm)} → ${num(waists.at(-1)!.cm)} cm`:null;
 const waistCountLabel=`${waists.length} measurement${waists.length===1?"":"s"}`;
 const text=[`TRAINING REVIEW — ${selectedMonth}`,`${workouts.length} completed session${workouts.length===1?"":"s"} on ${days} day${days===1?"":"s"}`,`${sets} working set${sets===1?"":"s"}`,`Lifting volume: ${volume} ${state.settings.defaultUnit}·reps (exact loaded reps; excludes warm-ups)`,...activities.map(({type,totals:t})=>{const timePart=t.minutesIncomplete ? "time not fully recorded" : t.minutes > 0 ? totalTimeText(t.minutes, 2) : null;const distPart=t.distanceIncomplete ? "distance not fully recorded" : t.distance > 0 ? distanceText(t.distance, inMetres(type)) : null;const rUnit = state.settings.defaultUnit; const rVal = rUnit === 'lb' ? t.ruckKgKm * 2.2046226218 : t.ruckKgKm; const ruckPart=type==='ruck'&&t.ruckKgKm>0?`${num(rVal)} ${rUnit}·km`:null;const parts=[timePart,distPart,ruckPart].filter(Boolean);return `${labels[type]}: ${parts.length ? parts.join(" · ") : "Logged"}`;}),...(records.length?['Best main-lift sets this month:',...records.map(([name,r])=>`${name}: ${r.display}`)]:[]),...(bodyweight?[`Bodyweight: ${bodyweight} (${bodyweightCountLabel})`]:[]),...(waistSummary?[`Waist: ${waistSummary} (${waistCountLabel})`]:[])].join('\n');
 return <div className="feature-panel monthly-review-panel"><div className="monthly-review-controls"><Button variant="outline" onClick={async()=>{if(await copyText(text)){setManualCopy(false);toast.success('Review copied');}else{setManualCopy(true);toast.error('Select and copy the review in the text box below.');}}}>Copy</Button></div>{manualCopy&&<label className="field-label">Review text — select and copy<Textarea readOnly value={text} onFocus={event=>event.currentTarget.select()} className="mt-2 min-h-48"/></label>}<div className="monthly-review-stats"><div><strong>{workouts.length}</strong><span>{workouts.length===1?'session':'sessions'} · {days} {days===1?'day':'days'}</span></div><div><strong>{sets}</strong><span>{sets===1?'working set':'working sets'}</span></div><div><strong>{volume} {state.settings.defaultUnit}·reps</strong><span>lifting volume</span></div></div>{activities.length>0&&<div className="monthly-review-section"><h3>Activities</h3><div className="monthly-review-activities">{activities.map(({type,totals:t})=>{const isM = type === 'swim' || type === 'row'; const rUnit = state.settings.defaultUnit; const rVal = rUnit === 'lb' ? t.ruckKgKm * 2.2046226218 : t.ruckKgKm; return <div key={type}><strong>{labels[type]}</strong><span>{[t.minutesIncomplete?"time not fully recorded":t.minutes>0?`${num(t.minutes)} min`:null,t.distanceIncomplete?"distance not fully recorded":t.distance>0?(isM?`${num(t.distance*1000)} m`:`${num(t.distance)} km`):null,type==='ruck'&&t.ruckKgKm>0?`${num(rVal)} ${rUnit}·km`:null].filter(Boolean).join(' · ')||'Logged'}</span></div>;})}</div></div>}{records.length>0&&<div className="monthly-review-section"><h3>Best main-lift sets</h3><div className="monthly-review-records">{records.map(([name,r])=><p key={name}><span>{name}</span><strong>{r.display}</strong></p>)}</div></div>}{bodyweight&&<p className="monthly-review-weight">Bodyweight <strong>{bodyweight}</strong> · {bodyweightCountLabel}</p>}{waistSummary&&<p className="monthly-review-weight">Waist <strong>{waistSummary}</strong> · {waistCountLabel}</p>}{!workouts.length&&!weights.length&&!waists.length&&<p className="feature-note">No completed training or measurement entries in this month.</p>}<p className="monthly-review-footnote">Lifting volume counts exact loaded reps and excludes warm-ups.</p></div>;
}

// Collapsed disclosures do not mount their costly history calculations. Keep a
// panel mounted after its first opening so its date/filter choices survive closing.
export function ActivityHistory(props: Parameters<typeof ActivityHistoryContent>[0]) {
 const [loaded,setLoaded]=useState(false);
 return <details className="page-disclosure" onToggle={event=>{if(event.currentTarget.open)setLoaded(true);}}><summary><span>Activity history<small>Runs, rucks, bike, circuits and more</small></span><ChevronDown/></summary>{loaded&&<ActivityHistoryContent {...props}/>}</details>;
}
