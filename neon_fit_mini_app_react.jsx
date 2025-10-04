import React, { useEffect, useMemo, useState } from "react";
import { LogOut, Users, CalendarDays, Dumbbell, Plus, Shield, UserRound, KeyRound, Trash2, PenSquare, Clock, Settings, Check } from "lucide-react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import * as bcrypt from "bcryptjs";

// ---- Fallback CSS (на случай, если Tailwind в превью не подхватился) ----
const GLOBAL_CSS = `
  .nf-bg{min-height:100vh;color:#fff;background:
    radial-gradient(1200px 600px at 50% -40%, rgba(236,72,153,.18), transparent 60%),
    radial-gradient(1000px 500px at 100% 0, rgba(6,182,212,.18), transparent 60%),
    #000;}
  .nf-card{border-radius:16px;padding:16px;background:rgba(24,24,27,.7);border:1px solid #27272a;backdrop-filter:blur(6px);
    box-shadow:0 0 0 1px rgba(255,255,255,.02),0 0 32px rgba(58,97,255,.12);}
  .nf-input{width:100%;height:40px;padding:0 12px;border-radius:12px;background:#09090b;border:1px solid #27272a;color:#fff;}
  .nf-btn{height:40px;border-radius:12px;border:1px solid #27272a;background:#0a0a0a;color:#fff;padding:0 16px;}
  .nf-muted{color:#a1a1aa;font-size:12px}
`;
const GlobalStyles: React.FC = () => <style>{GLOBAL_CSS}</style>;

/**
 * NeonFit + Supabase — мини‑приложение записи в студию в стиле «неон».
 * FIX: вернул прежний интерфейс, но из формы создания пользователя
 *       убрал выпадающий список «тренер». Клиенты просто добавляются в БД.
 */

// ---------------- Supabase client (без import.meta.env) ------------------
const SUPABASE_URL = "https://cvamhqoewhkjulsuszsb.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN2YW1ocW9ld2hranVsc3VzenNiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk1MDMwODUsImV4cCI6MjA3NTA3OTA4NX0.TxoN7z7mcc4Shk-mKPwYbhrilHsc7jPsIfFLHosEVhQ";
const sb: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

type Role = "admin" | "trainer" | "client";

interface User { id: string; role: Role; name: string; login: string; password: string; trainer_id?: string | null }
interface Slot { id: string; trainer_id: string; start_ts: string; end_ts: string; capacity: number }

// ---- UI helpers ---------------------------------------------------------
function cx(...cls: (string | false | null | undefined)[]) { return cls.filter(Boolean).join(" "); }

const Card: React.FC<{ className?: string; children: React.ReactNode }>=({ className, children }) => (
  <div className={cx("nf-card ",
    "rounded-2xl p-4 sm:p-5 bg-zinc-900/70 border border-zinc-800 shadow-[0_0_0_1px_rgba(255,255,255,0.02),0_0_32px_0px_rgba(58,97,255,0.12)] backdrop-blur-md",
    className
  )}>{children}</div>
);

const NeonIconWrap: React.FC<{ children: React.ReactNode; tint?: "pink"|"cyan"|"violet"|"lime" }>=({ children, tint="pink" }) => {
  const glow = { pink:"shadow-[0_0_30px_6px_rgba(236,72,153,0.25)] text-pink-400", cyan:"shadow-[0_0_30px_6px_rgba(6,182,212,0.25)] text-cyan-400", violet:"shadow-[0_0_30px_6px_rgba(139,92,246,0.25)] text-violet-400", lime:"shadow-[0_0_30px_6px_rgba(132,204,22,0.25)] text-lime-400" }[tint];
  return <div className={cx("w-11 h-11 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center", glow)}>{children}</div>;
};

const Button: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & {variant?: "primary"|"ghost"|"danger"}> = ({ className, variant="primary", ...props }) => (
  <button {...props} className={cx("nf-btn ","px-4 h-10 rounded-xl text-sm font-medium transition-all",
    variant==="primary" && "bg-zinc-900 border border-zinc-800 hover:border-pink-400/40 hover:shadow-[0_0_24px_rgba(236,72,153,0.2)]",
    variant==="ghost" && "bg-transparent border border-zinc-800 hover:border-white/30",
    variant==="danger" && "bg-red-900/20 border border-red-600/30 text-red-300 hover:shadow-[0_0_24px_rgba(248,113,113,0.25)]",
    className)} />
);

// ---- Data layer (Supabase) ---------------------------------------------
async function sbEnsureSeed() {
  const { data: existing, error } = await sb.from("app_users").select("id").limit(1);
  if (error) { console.warn(error.message); return; }
  if (existing && existing.length) return;

  const salt = bcrypt.genSaltSync(10);
  const { data: created } = await sb.from("app_users").insert([
    { role:"admin",   name:"Администратор", login:"admin",  password: bcrypt.hashSync("Adm1n#W8rEw9!", salt) },
    { role:"trainer", name:"Антон Тренер",  login:"anton",  password: bcrypt.hashSync("Tr@iner_9Qv*31", salt) },
    { role:"client",  name:"Мария Клиент",  login:"maria",  password: bcrypt.hashSync("Cl1ent$F3_yaQ",  salt) },
  ]).select();
  const trainerId = created?.find(u=>u.role==="trainer")?.id as string;
  const clientId = created?.find(u=>u.role==="client")?.id as string;
  if (trainerId && clientId) {
    await sb.from("app_users").update({ trainer_id: trainerId }).eq("id", clientId);
    const base = new Date();
    const slots = [1,2,3,4].map(i=>{
      const start = new Date(base.getTime()+i*60*60*1000);
      const end = new Date(start.getTime()+45*60*1000);
      return { trainer_id: trainerId, start_ts: start.toISOString(), end_ts: end.toISOString(), capacity: i%2===0?3:1 };
    });
    await sb.from("slots").insert(slots);
  }
}

function isBcryptHash(v: string){ return /^\$2[aby]\$/.test(v); }
async function sbLogin(login: string, password: string): Promise<User | null> {
  const { data } = await sb.from("app_users").select("*").eq("login", login).maybeSingle();
  if (!data) return null;
  const stored = (data as any).password as string;
  let ok = false;
  if (isBcryptHash(stored)) ok = bcrypt.compareSync(password, stored); else ok = stored === password;
  return ok ? (data as unknown as User) : null;
}

async function sbGetUsers(): Promise<User[]> {
  const { data } = await sb.from("app_users").select("*").order("role");
  return (data??[]) as unknown as User[];
}

async function sbCreateUser(u: {role:Role; name:string; login:string; password:string}){
  const hash = bcrypt.hashSync(u.password, 10);
  const { data } = await sb.from("app_users").insert({...u, password: hash}).select();
  return (data?.[0]) as unknown as User;
}

async function sbDeleteUser(id: string){ await sb.from("app_users").delete().eq("id", id); }

async function sbGetSlots(trainerId?: string): Promise<Slot[]> {
  const q = trainerId ? sb.from("slots").select("*").eq("trainer_id", trainerId) : sb.from("slots").select("*");
  const { data } = await q.order("start_ts", { ascending: true });
  return (data??[]) as unknown as Slot[];
}

async function sbAddSlot(payload: {trainer_id:string; start_ts:string; end_ts:string; capacity:number}){ const { data } = await sb.from("slots").insert(payload).select(); return data?.[0] as Slot; }
async function sbRemoveSlot(id: string){ await sb.from("slots").delete().eq("id", id); }

async function sbMyBookings(clientId: string){ const { data } = await sb.from("bookings").select("slot:slots(*), slot_id").eq("client_id", clientId); return (data??[]) as any[]; }
async function sbBook(slotId: string, clientId: string){ await sb.from("bookings").insert({ slot_id: slotId, client_id: clientId }); }
async function sbCancel(slotId: string, clientId: string){ await sb.from("bookings").delete().eq("slot_id", slotId).eq("client_id", clientId); }

// ---- Session ------------------------------------------------------------
function useSession(){
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(()=>{ (async()=>{ await sbEnsureSeed(); setReady(true); })(); },[]);
  return { user, setUser, ready } as const;
}

// ---- Components ---------------------------------------------------------
function LoginForm({ onLogin }: { onLogin: (u: User) => void }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const tryLogin = async () => {
    const u = await sbLogin(login.trim(), password);
    if (!u) { setError("Неверные данные или нет таблиц в Supabase"); return; }
    onLogin(u);
  };

  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <Card className="w-full max-w-md">
        <div className="flex items-center gap-3 mb-4">
          <NeonIconWrap><Shield size={20}/></NeonIconWrap>
          <div>
            <h2 className="text-xl font-semibold">Вход в систему</h2>
            <p className="text-zinc-400 text-sm">Доступ выдает администратор</p>
          </div>
        </div>
        <div className="space-y-3">
          <input name="nf_login" autoComplete="username" value={login} onChange={e=>setLogin(e.target.value)} placeholder="Логин" className="nf-input w-full h-10 px-3 rounded-xl bg-zinc-950 border border-zinc-800 focus:outline-none focus:ring-2 focus:ring-pink-500/40"/>
          <input name="nf_password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Пароль" type="password" className="nf-input w-full h-10 px-3 rounded-xl bg-zinc-950 border border-zinc-800 focus:outline-none focus:ring-2 focus:ring-pink-500/40"/>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <>
            <Button onClick={tryLogin} className="w-full">Войти</Button>
            <p className="text-xs text-zinc-500">Логины/пароли выдаёт админ</p>
          </>
        </div>
      </Card>
    </div>
  );
}

function AdminPanel() {
  const [users, setUsers] = useState<User[]>([]);
  const [form, setForm] = useState<{role: Role; name: string; login: string; password: string}>({ role:"client", name:"", login:"", password:"" });

  useEffect(()=>{ (async()=>{ const list = await sbGetUsers(); setUsers(list); })(); },[]);

  const createUser = async () => {
    if(!form.name || !form.login || !form.password) return;
    const created = await sbCreateUser(form);
    if (created) { setUsers(prev=>[...prev, created]); setForm({ role:"client", name:"", login:"", password:"" }); }
  };
  const deleteUser = async (id: string) => { await sbDeleteUser(id); setUsers(prev=>prev.filter(u=>u.id!==id)); };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <div className="flex items-center gap-3 mb-4">
          <NeonIconWrap tint="violet"><Users size={20}/></NeonIconWrap>
          <h3 className="text-lg font-semibold">Создать пользователя</h3>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <select value={form.role} onChange={e=>setForm({...form, role: e.target.value as Role})} className="nf-input h-10 px-3 rounded-xl bg-zinc-950 border border-zinc-800">
            <option value="client">Клиент</option>
            <option value="trainer">Тренер</option>
            <option value="admin">Админ</option>
          </select>
          <input placeholder="Имя" value={form.name} onChange={e=>setForm({...form, name: e.target.value})} className="nf-input h-10 px-3 rounded-xl bg-zinc-950 border border-zinc-800"/>
          <input placeholder="Логин" value={form.login} onChange={e=>setForm({...form, login: e.target.value})} className="nf-input h-10 px-3 rounded-xl bg-zinc-950 border border-zinc-800"/>
          <input placeholder="Пароль" value={form.password} onChange={e=>setForm({...form, password: e.target.value})} type="password" className="nf-input h-10 px-3 rounded-xl bg-zinc-950 border border-zinc-800"/>
        </div>
        <div className="mt-3 flex gap-2">
          <Button onClick={createUser} className="flex items-center gap-2"><Plus size={16}/>Создать</Button>
          <div className="text-xs text-zinc-400 flex items-center gap-1"><KeyRound size={14}/> Логин/пароль отдает админ</div>
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-3 mb-4">
          <NeonIconWrap tint="cyan"><UserRound size={20}/></NeonIconWrap>
          <h3 className="text-lg font-semibold">Пользователи</h3>
        </div>
        <div className="space-y-2 max-h-[360px] overflow-auto pr-1">
          {users.map(u=> (
            <div key={u.id} className="flex items-center justify-between bg-zinc-950/60 border border-zinc-800 rounded-xl p-3">
              <div>
                <div className="font-medium">{u.name} <span className="text-xs text-zinc-400">@{u.login}</span></div>
                <div className="text-xs text-zinc-500">роль: {u.role}</div>
              </div>
              {u.role!=="admin" && (
                <Button variant="danger" onClick={()=>deleteUser(u.id)} className="h-9 px-3"><Trash2 size={16}/></Button>
              )}
            </div>
          ))}
        </div>
      </Card>

      <TrainerSlotEditor/>
    </div>
  );
}

function TrainerSlotEditor({ onlyForTrainerId }: { onlyForTrainerId?: string }) {
  const [users, setUsers] = useState<User[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);

  useEffect(()=>{ (async()=>{ setUsers(await sbGetUsers()); setSlots(await sbGetSlots(onlyForTrainerId)); })(); }, [onlyForTrainerId]);

  const [form, setForm] = useState<{trainer_id: string; date: string; time: string; duration: number; capacity: number}>(
    { trainer_id: onlyForTrainerId || "", date: new Date().toISOString().slice(0,10), time: "10:00", duration: 45, capacity: 3 }
  );

  const addSlot = async () => {
    const { trainer_id, date, time, duration, capacity } = form;
    const trainer = trainer_id || users.find(u=>u.role==="trainer")?.id || "";
    if (!trainer) return; const [h, m] = time.split(":").map(Number);
    const start = new Date(date+"T00:00:00"); start.setHours(h,m,0,0); const end = new Date(start.getTime()+duration*60*1000);
    const created = await sbAddSlot({ trainer_id: trainer, start_ts: start.toISOString(), end_ts: end.toISOString(), capacity });
    if (created) setSlots(prev => [created, ...prev]);
  };

  const removeSlot = async (id: string) => { await sbRemoveSlot(id); setSlots(prev=>prev.filter(s=>s.id!==id)); };

  return (
    <Card className="lg:col-span-2">
      <div className="flex items-center gap-3 mb-4">
        <NeonIconWrap tint="lime"><CalendarDays size={20}/></NeonIconWrap>
        <h3 className="text-lg font-semibold">Групповые/персональные слоты</h3>
      </div>

      <div className="grid md:grid-cols-5 gap-3 mb-3">
        <select value={form.trainer_id} onChange={e=>setForm({...form, trainer_id: e.target.value})} className="nf-input h-10 px-3 rounded-xl bg-zinc-950 border border-zinc-800">
          {users.filter(u=>u.role==="trainer").map(t=>(<option key={t.id} value={t.id}>{t.name}</option>))}
        </select>
        <input type="date" value={form.date} onChange={e=>setForm({...form, date: e.target.value})} className="nf-input h-10 px-3 rounded-xl bg-zinc-950 border border-zinc-800"/>
        <input type="time" value={form.time} onChange={e=>setForm({...form, time: e.target.value})} className="nf-input h-10 px-3 rounded-xl bg-zinc-950 border border-zinc-800"/>
        <input type="number" min={15} step={5} value={form.duration} onChange={e=>setForm({...form, duration: Number(e.target.value)})} placeholder="мин" className="nf-input h-10 px-3 rounded-xl bg-zinc-950 border border-zinc-800"/>
        <input type="number" min={1} value={form.capacity} onChange={e=>setForm({...form, capacity: Number(e.target.value)})} placeholder="мест" className="nf-input h-10 px-3 rounded-xl bg-zinc-950 border border-zinc-800"/>
      </div>
      <Button onClick={addSlot} className="mb-4 flex items-center gap-2"><Plus size={16}/>Добавить слот</Button>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
        {slots.map(s=> (
          <div key={s.id} className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-3">
            <div className="flex items-center justify-between">
              <div className="font-medium flex items-center gap-2"><Dumbbell size={16}/> {users.find(u=>u.id===s.trainer_id)?.name}</div>
              <Button variant="danger" onClick={()=>removeSlot(s.id)} className="h-8 px-3"><Trash2 size={14}/></Button>
            </div>
            <div className="text-sm text-zinc-400 mt-1 flex items-center gap-2"><Clock size={14}/>{fmtDT(s.start_ts)} – {fmtTime(s.end_ts)}</div>
            <div className="text-xs text-zinc-500 mt-2">Мест: {s.capacity}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function ClientBookings({ me }: { me: User }) {
  const [users, setUsers] = useState<User[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [my, setMy] = useState<any[]>([]);

  useEffect(()=>{ (async()=>{ setUsers(await sbGetUsers()); setSlots(await sbGetSlots()); setMy(await sbMyBookings(me.id)); })(); }, [me.id]);

  const mine = my.map(x=>x.slot as Slot);
  const mineIds = new Set(mine.map(s=>s.id));
  const canBook = slots.filter(s => !mineIds.has(s.id));

  const book = async (id: string) => { await sbBook(id, me.id); setMy(await sbMyBookings(me.id)); };
  const cancel = async (id: string) => { await sbCancel(id, me.id); setMy(await sbMyBookings(me.id)); };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <div className="flex items-center gap-3 mb-3">
          <NeonIconWrap tint="cyan"><CalendarDays size={20}/></NeonIconWrap>
          <h3 className="text-lg font-semibold">Мои записи</h3>
        </div>
        {mine.length===0 && <p className="text-sm text-zinc-400">Пока нет записей</p>}
        <div className="space-y-2">
          {mine.map(s=> (
            <div key={s.id} className="flex items-center justify-between bg-zinc-950/60 border border-zinc-800 rounded-xl p-3">
              <div>
                <div className="font-medium">{users.find(u=>u.id===s.trainer_id)?.name}</div>
                <div className="text-sm text-zinc-400">{fmtDT(s.start_ts)} – {fmtTime(s.end_ts)}</div>
              </div>
              <Button variant="danger" onClick={()=>cancel(s.id)} className="h-9">Отменить</Button>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-3 mb-3">
          <NeonIconWrap tint="violet"><Dumbbell size={20}/></NeonIconWrap>
          <h3 className="text-lg font-semibold">Доступные тренировки</h3>
        </div>
        <div className="space-y-2 max-h-[360px] overflow-auto pr-1">
          {canBook.map(s=> (
            <div key={s.id} className="flex items-center justify-between bg-zinc-950/60 border border-zinc-800 rounded-xl p-3">
              <div>
                <div className="font-medium">{users.find(u=>u.id===s.trainer_id)?.name}</div>
                <div className="text-sm text-zinc-400">{fmtDT(s.start_ts)} – {fmtTime(s.end_ts)}</div>
              </div>
              <Button onClick={()=>book(s.id)} className="h-9 flex items-center gap-2"><Check size={16}/>Записаться</Button>
            </div>
          ))}
          {canBook.length===0 && <div className="text-sm text-zinc-500">Нет свободных слотов</div>}
        </div>
      </Card>
    </div>
  );
}

function TrainerToday({ me }: { me: User }) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const today = useMemo(() => new Date().toISOString().slice(0,10), []);

  useEffect(()=>{ (async()=>{ const all = await sbGetSlots(me.id); setSlots(all.filter(s=>s.start_ts.slice(0,10)===today)); })(); }, [me.id, today]);

  return (
    <Card>
      <div className="flex items-center gap-3 mb-3">
        <NeonIconWrap tint="cyan"><CalendarDays size={20}/></NeonIconWrap>
        <h3 className="text-lg font-semibold">Сегодняшние тренировки</h3>
      </div>
      {slots.length===0 && <p className="text-sm text-zinc-400">На сегодня слотов нет</p>}
      <div className="space-y-2">
        {slots.map(s => (
          <div key={s.id} className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-3">
            <div className="font-medium">{fmtDT(s.start_ts)} – {fmtTime(s.end_ts)}</div>
            <div className="text-sm text-zinc-400">Вместимость: {s.capacity}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Shell({ me, onLogout }: { me: User, onLogout: ()=>void }) {
  const [tab, setTab] = useState<string>("home");
  const [counts, setCounts] = useState({ trainers: 0, clients: 0, total: 0 });

  useEffect(()=>{ (async()=>{ const all = await sbGetUsers(); const trainers = all.filter(u=>u.role==="trainer").length; const clients = all.filter(u=>u.role==="client").length; setCounts({ trainers, clients, total: all.length }); })(); },[]);

  return (
    <div className="max-w-5xl mx-auto px-4 pb-14">
      <div className="sticky top-0 z-10 pt-5 pb-4 bg-gradient-to-b from-black to-transparent">
        <div className="flex items-center justify-between">
          <div className="text-lg font-semibold">NeonFit</div>
          <Button onClick={onLogout} className="flex items-center gap-2"><LogOut size={16}/>Выйти</Button>
        </div>
      </div>

      <h1 className="text-2xl font-bold mb-1">Панель {me.role === "admin" ? "администратора" : me.role === "trainer" ? "тренера" : "клиента"}</h1>
      <p className="text-zinc-400 mb-4">Добро пожаловать, {me.name}</p>

      <Card className="flex gap-2 overflow-x-auto">
        <IconTab icon={<Users size={18}/>} label="Главная" active={tab==="home"} onClick={()=>setTab("home")} />
        {me.role === "admin" && (<IconTab icon={<Settings size={18}/>} label="Админ" active={tab==="admin"} onClick={()=>setTab("admin")} />)}
        {me.role !== "admin" && (<IconTab icon={<CalendarDays size={18}/>} label="Расписание" active={tab==="schedule"} onClick={()=>setTab("schedule")} />)}
        {me.role === "trainer" && (<IconTab icon={<PenSquare size={18}/>} label="Слоты" active={tab==="slots"} onClick={()=>setTab("slots")} />)}
      </Card>

      <div className="grid sm:grid-cols-3 gap-3 my-4">
        <Stat title="Пользователей" value={counts.total} tint="pink" icon={<Users/>}/>
        <Stat title="Тренеров" value={counts.trainers} tint="cyan" icon={<Dumbbell/>}/>
        <Stat title="Клиентов" value={counts.clients} tint="violet" icon={<UserRound/>}/>
      </div>

      {tab === "home" && ( me.role === "client" ? <ClientBookings me={me}/> : me.role === "trainer" ? <TrainerToday me={me}/> : <AdminPanel/> )}
      {tab === "admin" && me.role === "admin" && (<AdminPanel/>)}
      {tab === "schedule" && me.role === "client" && (<ClientBookings me={me}/>)}
      {tab === "slots" && me.role === "trainer" && (<div className="grid gap-4"><TrainerToday me={me}/><TrainerSlotEditor onlyForTrainerId={me.id}/></div>)}
    </div>
  );
}

function IconTab({ icon, label, active, onClick }:{ icon: React.ReactNode; label: string; active?: boolean; onClick: ()=>void }){
  return (
    <button onClick={onClick} className={cx("flex items-center gap-2 px-4 h-11 rounded-xl border transition-all", active ? "border-pink-400/40 shadow-[0_0_28px_rgba(236,72,153,0.2)]" : "border-zinc-800 hover:border-white/20")}> 
      <span className={cx(active?"text-pink-400":"text-zinc-300")}>{icon}</span>
      <span className="text-sm">{label}</span>
    </button>
  );
}

function Stat({ title, value, icon, tint }:{ title: string; value: number | string; icon: React.ReactNode; tint: "pink"|"cyan"|"violet" }){
  const glow = tint === "pink" ? "shadow-[0_0_34px_rgba(236,72,153,0.18)]" : tint === "cyan" ? "shadow-[0_0_34px_rgba(6,182,212,0.18)]" : "shadow-[0_0_34px_rgba(139,92,246,0.18)]";
  return (
    <Card className={cx("flex items-center justify-between", glow)}>
      <div>
        <div className="text-sm text-zinc-400">{title}</div>
        <div className="text-3xl font-semibold">{value}</div>
      </div>
      <NeonIconWrap tint={tint as any}>{icon}</NeonIconWrap>
    </Card>
  );
}

// ---- Utils --------------------------------------------------------------
function fmtDT(iso: string){ const d = new Date(iso); return d.toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
function fmtTime(iso: string){ const d = new Date(iso); return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); }

// ---- App ----------------------------------------------------------------
export default function App(){
  const { user, setUser, ready } = useSession();
  const logout = () => setUser(null);

  return (
    <div className="nf-bg min-h-screen text-white bg-black"><GlobalStyles/>
      <div className="max-w-5xl mx-auto px-4 pt-6">
        {!ready ? (
          <Card><div className="text-sm text-zinc-400">Подготовка базы…</div></Card>
        ) : !user ? (
          <LoginForm onLogin={setUser}/>
        ) : (
          <Shell me={user} onLogout={logout}/>
        )}
      </div>
      <footer className="text-center text-xs text-zinc-600 py-6">NeonFit demo • пароли хранятся как bcrypt-хэши</footer>
    </div>
  );
}
