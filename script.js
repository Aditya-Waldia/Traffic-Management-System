const navBtns = document.querySelectorAll('.nav-btn');
const panes = document.querySelectorAll('.pane');
const pageTitle = document.getElementById('pageTitle');
const clockEl = document.getElementById('clock');
const dateEl = document.getElementById('date');
const totalCountEl = document.getElementById('totalCount');
const pendingCountEl = document.getElementById('pendingCount');
const passedCountEl = document.getElementById('passedCount');
const activeUsersCountEl = document.getElementById('activeUsersCount');

const quickAddBtn = document.getElementById('quickAddBtn');
const viewManageBtn = document.getElementById('viewManageBtn');
const toggleAddForm = document.getElementById('toggleAddForm');
const addForm = document.getElementById('addForm');
const addVehicleBtn = document.getElementById('addVehicleBtn');
const cancelAddBtn = document.getElementById('cancelAddBtn');

const searchInput = document.getElementById('searchInput');
const statusFilter = document.getElementById('statusFilter');
const sortSelect = document.getElementById('sortSelect');

const vehiclesTableBody = document.querySelector('#vehiclesTable tbody');
const paginationEl = document.getElementById('pagination');

const toast = document.getElementById('toast');
const modal = document.getElementById('modal');
const modalMessage = document.getElementById('modalMessage');
const modalConfirm = document.getElementById('modalConfirm');
const modalCancel = document.getElementById('modalCancel');

const logoutBtn = document.getElementById('logoutBtn');
const loginOverlay = document.getElementById('loginOverlay');
const doLogin = document.getElementById('doLogin');
const doSignup = document.getElementById('doSignup');
const loginName = document.getElementById('loginName');
const loginPass = document.getElementById('loginPass');
const loginErr = document.getElementById('loginErr');
const roleSelect = document.getElementById('roleSelect');
const userNameEl = document.getElementById('userName');
const roleTag = document.getElementById('roleTag');

const themeToggle = document.getElementById('themeToggle');

const exportPDFBtn = document.getElementById('exportPDFBtn');
const syncBtn = document.getElementById('syncBtn');

let vehicles = JSON.parse(localStorage.getItem('vehicles')) || [];
let users = JSON.parse(localStorage.getItem('tms_users')) || [];
let currentUser = JSON.parse(localStorage.getItem('tms_user')) || null;
let pendingConfirm = null;
let socket = null;

try {
  socket = io();
  socket.on('connect', ()=>{ console.log('socket connected'); });
  socket.on('vehicles_update', serverVehicles => {
    vehicles = serverVehicles;
    saveVehicles(false);
    showToast('Synced from server');
  });
  socket.on('active_users', count => {
    activeUsersCountEl.innerText = count;
  });
} catch(e){ /* no server */ }

// UTIL
function nowStr(ts = Date.now()){
  const d = new Date(ts);
  return d.toLocaleTimeString() + ' • ' + d.toLocaleDateString();
}
function showToast(msg){
  toast.innerText = msg;
  toast.classList.remove('hidden');
  setTimeout(()=> toast.classList.add('hidden'), 2000);
}
function showModal(message, onConfirm){
  modalMessage.innerText = message;
  modal.classList.remove('hidden');
  pendingConfirm = onConfirm;
}
modalConfirm.addEventListener('click', ()=>{
  if(pendingConfirm) pendingConfirm();
  pendingConfirm = null;
  modal.classList.add('hidden');
});
modalCancel.addEventListener('click', ()=>{ pendingConfirm=null; modal.classList.add('hidden'); });

// CLOCK
function updateClock(){
  const d = new Date();
  clockEl.innerText = d.toLocaleTimeString();
  dateEl.innerText = d.toLocaleDateString(undefined,{weekday:'short', month:'short', day:'numeric'});
}
setInterval(updateClock,1000); updateClock();

// NAV
navBtns.forEach(btn=>{
  btn.addEventListener('click', ()=>{
    navBtns.forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    const target = btn.dataset.target;
    panes.forEach(p => p.classList.toggle('active', p.id === target));
    pageTitle.innerText = btn.textContent.trim();
    if(target === 'analytics') renderCharts();
    if(target === 'map') renderMapMarkers();
  });
});

// THEME
function applyTheme(){ if(localStorage.getItem('tms_theme')==='light'){ document.documentElement.classList.add('light'); themeToggle.checked=true } else { document.documentElement.classList.remove('light'); themeToggle.checked=false } }
themeToggle.addEventListener('change', ()=>{ if(themeToggle.checked){ localStorage.setItem('tms_theme','light'); document.documentElement.classList.add('light') } else { localStorage.removeItem('tms_theme'); document.documentElement.classList.remove('light') } });
applyTheme();

// AUTH: signup/login (localStorage)
function persistUsers(){ localStorage.setItem('tms_users', JSON.stringify(users)); }
function setCurrentUser(u){ currentUser=u; localStorage.setItem('tms_user', JSON.stringify(u)); userNameEl.innerText = u.username; roleTag.innerText = u.role; }
function clearCurrentUser(){ currentUser=null; localStorage.removeItem('tms_user'); userNameEl.innerText='Guest'; roleTag.innerText='—'; }

// bootstrap demo user if none
if(users.length === 0){
  users.push({ username: 'Aditya', password: 'Aditya', role: 'Admin' });
  persistUsers();
}

function openLogin(){ loginOverlay.classList.remove('hidden'); }
function closeLogin(){ loginOverlay.classList.add('hidden'); loginErr.innerText = ''; loginName.value=''; loginPass.value=''; }

doSignup.addEventListener('click', ()=>{
  const u = loginName.value.trim();
  const p = loginPass.value.trim();
  const r = roleSelect.value;
  if(!u || !p){ loginErr.innerText = 'Fill fields'; return; }
  if(users.find(x=>x.username===u)){ loginErr.innerText = 'User exists'; return; }
  users.push({ username:u, password:p, role:r });
  persistUsers();
  showToast('Signed up — please login');
});

doLogin.addEventListener('click', ()=>{
  const u = loginName.value.trim();
  const p = loginPass.value.trim();
  const found = users.find(x=>x.username===u && x.password===p);
  if(!found){ loginErr.innerText = 'Invalid credentials'; return; }
  setCurrentUser(found);
  closeLogin();
  showToast('Welcome ' + found.username);
  if(socket) socket.emit('user_join', found.username);
});

logoutBtn.addEventListener('click', ()=> {
  showModal('Logout and clear session?', ()=>{
    if(socket && currentUser) socket.emit('user_leave', currentUser.username);
    clearCurrentUser();
    localStorage.removeItem('vehicles');
    location.reload();
  });
});

if(!currentUser) openLogin();
else { userNameEl.innerText = currentUser.username; roleTag.innerText = currentUser.role; if(socket) socket.emit('user_join', currentUser.username); }

// CRUD: vehicles (local + optional server)
function saveVehicles(emit=true){
  localStorage.setItem('vehicles', JSON.stringify(vehicles));
  renderCounts();
  renderTable();
  renderCharts();
  if(emit && socket) socket.emit('vehicles_update', vehicles);
}
function addVehicleFromForm(){
  const id = document.getElementById('vehicleId').value.trim();
  const type = document.getElementById('vehicleType').value.trim();
  const priority = parseInt(document.getElementById('vehiclePriority').value,10);
  const lat = parseFloat(document.getElementById('vehicleLat').value);
  const lng = parseFloat(document.getElementById('vehicleLng').value);
  if(!id || !type || isNaN(priority)){ showToast('Please fill ID, Type, Priority'); return; }
  const v = { id, type, priority, status:'Pending', time:Date.now() };
  if(!isNaN(lat) && !isNaN(lng)){ v.lat = lat; v.lng = lng; }
  else {
    const coords = randomCoordsNear(28.7041,77.1025, 0.05); // fallback to Delhi-area random
    v.lat = coords.lat; v.lng = coords.lng;
  }
  vehicles.push(v);
  vehicles.sort((a,b)=>b.priority - a.priority);
  saveVehicles();
  document.getElementById('vehicleId').value=''; document.getElementById('vehicleType').value=''; document.getElementById('vehiclePriority').value=''; document.getElementById('vehicleLat').value=''; document.getElementById('vehicleLng').value='';
  addForm.classList.add('hidden');
  showToast('Vehicle added');
}
addVehicleBtn.addEventListener('click', addVehicleFromForm);
toggleAddForm.addEventListener('click', ()=> addForm.classList.toggle('hidden'));
cancelAddBtn.addEventListener('click', ()=> addForm.classList.add('hidden'));

function randomCoordsNear(lat0, lng0, spread=0.02){
  const lat = lat0 + (Math.random()-0.5)*spread;
  const lng = lng0 + (Math.random()-0.5)*spread;
  return {lat, lng};
}

function renderCounts(){
  totalCountEl.innerText = vehicles.length;
  pendingCountEl.innerText = vehicles.filter(v=>v.status==='Pending').length;
  passedCountEl.innerText = vehicles.filter(v=>v.status==='Passed').length;
  activeUsersCountEl.innerText = '—'; // server will update if connected
}

const PAGE_SIZE = 8;
let currentPage = 1;
function renderTable(){
  let filtered = vehicles.slice();
  const q = searchInput.value.trim().toLowerCase();
  if(q) filtered = filtered.filter(v=>v.id.toLowerCase().includes(q) || v.type.toLowerCase().includes(q));
  const sf = statusFilter.value;
  if(sf !== 'all') filtered = filtered.filter(v=>v.status===sf);
  const s = sortSelect.value;
  if(s==='priority_desc') filtered.sort((a,b)=>b.priority - a.priority);
  if(s==='priority_asc') filtered.sort((a,b)=>a.priority - b.priority);
  if(s==='time_desc') filtered.sort((a,b)=>b.time - a.time);
  if(s==='time_asc') filtered.sort((a,b)=>a.time - b.time);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if(currentPage>totalPages) currentPage = totalPages;
  const start = (currentPage-1)*PAGE_SIZE;
  const pageItems = filtered.slice(start, start+PAGE_SIZE);

  vehiclesTableBody.innerHTML = pageItems.map((v)=>{
    const time = new Date(v.time).toLocaleTimeString();
    const idx = vehicles.indexOf(v);
    return `<tr>
      <td>${v.id}</td>
      <td>${v.type}</td>
      <td>${v.priority}</td>
      <td>${time}</td>
      <td>${v.lat?.toFixed(5)||'—'}</td>
      <td>${v.lng?.toFixed(5)||'—'}</td>
      <td><span class="status ${v.status}">${v.status}</span></td>
      <td>
        <button data-act="pass" data-i="${idx}">✅</button>
        <button data-act="edit" data-i="${idx}">✏️</button>
        <button data-act="remove" data-i="${idx}">❌</button>
        <button data-act="pin" data-i="${idx}">📍</button>
      </td>
    </tr>`;
  }).join('');
  // pagination
  paginationEl.innerHTML = '';
  for(let p=1;p<=totalPages;p++){
    const btn = document.createElement('button');
    btn.textContent = p;
    btn.className = p===currentPage ? 'ghost' : '';
    btn.addEventListener('click', ()=>{ currentPage=p; renderTable(); });
    paginationEl.appendChild(btn);
  }
}

vehiclesTableBody.addEventListener('click', (e)=>{
  const btn = e.target.closest('button');
  if(!btn) return;
  const act = btn.dataset.act;
  const i = Number(btn.dataset.i);
  if(act==='pass'){ vehicles[i].status = 'Passed'; saveVehicles(); showToast('Marked passed'); }
  if(act==='remove'){ showModal('Remove vehicle ' + vehicles[i].id + '?', ()=>{ vehicles.splice(i,1); saveVehicles(); showToast('Removed'); }); }
  if(act==='edit'){ editVehicle(i); }
  if(act==='pin'){ panToVehicleOnMap(vehicles[i]); }
});

function editVehicle(i){
  const v = vehicles[i];
  modalMessage.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px">
      <input id="editType" placeholder="Type" value="${v.type}" />
      <input id="editPriority" type="number" min="1" max="10" placeholder="Priority" value="${v.priority}" />
      <input id="editLat" placeholder="Latitude" value="${v.lat||''}" />
      <input id="editLng" placeholder="Longitude" value="${v.lng||''}" />
      <select id="editStatus">
        <option ${v.status==='Pending'?'selected':''}>Pending</option>
        <option ${v.status==='Passed'?'selected':''}>Passed</option>
      </select>
    </div>
  `;
  modal.classList.remove('hidden');
  pendingConfirm = ()=>{
    const newType = document.getElementById('editType').value.trim();
    const newPriority = Number(document.getElementById('editPriority').value);
    const newLat = parseFloat(document.getElementById('editLat').value);
    const newLng = parseFloat(document.getElementById('editLng').value);
    const newStatus = document.getElementById('editStatus').value;
    if(!newType || isNaN(newPriority)){ showToast('Invalid values'); modal.classList.add('hidden'); return; }
    v.type = newType; v.priority = newPriority; v.status = newStatus;
    if(!isNaN(newLat) && !isNaN(newLng)){ v.lat = newLat; v.lng = newLng; }
    vehicles.sort((a,b)=>b.priority - a.priority);
    saveVehicles();
    modal.classList.add('hidden');
    showToast('Updated');
    renderMapMarkers();
  };
}

// Filters & search events
searchInput.addEventListener('input', ()=>{ currentPage=1; renderTable(); });
statusFilter.addEventListener('change', ()=>{ currentPage=1; renderTable(); });
sortSelect.addEventListener('change', ()=>{ currentPage=1; renderTable(); });

// CHARTS
let typeChart=null, statusChart=null, priorityChart=null;
function gatherStats(){
  const byType = {};
  const byStatus = { Pending:0, Passed:0 };
  const priorityBuckets = Array.from({length:10},()=>0);
  vehicles.forEach(v=>{
    byType[v.type] = (byType[v.type]||0) + 1;
    byStatus[v.status] = (byStatus[v.status]||0) + 1;
    const p = Math.max(1, Math.min(10, Math.round(v.priority)));
    priorityBuckets[p-1] += 1;
  });
  return { byType, byStatus, priorityBuckets };
}
function renderCharts(){
  const stats = gatherStats();
  // type chart
  const typeCtx = document.getElementById('typeChart').getContext('2d');
  if(typeChart) typeChart.destroy();
  typeChart = new Chart(typeCtx, {
    type: 'doughnut',
    data: { labels: Object.keys(stats.byType), datasets:[{ data: Object.values(stats.byType) }] },
    options: { responsive:true, plugins:{legend:{position:'bottom'}} }
  });
  // status chart
  const statusCtx = document.getElementById('statusChart').getContext('2d');
  if(statusChart) statusChart.destroy();
  statusChart = new Chart(statusCtx, {
    type: 'pie',
    data:{ labels: Object.keys(stats.byStatus), datasets:[{ data: Object.values(stats.byStatus) }] },
    options:{ responsive:true, plugins:{legend:{position:'bottom'}} }
  });
  // priority chart
  const prCtx = document.getElementById('priorityChart').getContext('2d');
  if(priorityChart) priorityChart.destroy();
  priorityChart = new Chart(prCtx, {
    type:'bar',
    data:{ labels: Array.from({length:10}, (_,i)=> i+1 +''),
           datasets:[{ label:'Count', data: stats.priorityBuckets }] },
    options:{ responsive:true, plugins:{legend:{display:false}} }
  });
}

// MAP (Leaflet)
let map = null;
let markerLayer = null;
function initMap(){
  if(map) return;
  map = L.map('mapid').setView([28.7041,77.1025], 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution:'© OpenStreetMap contributors' }).addTo(map);
  markerLayer = L.layerGroup().addTo(map);
}
function renderMapMarkers(){
  initMap();
  markerLayer.clearLayers();
  vehicles.forEach(v=>{
    if(v.lat && v.lng){
      const m = L.marker([v.lat, v.lng]).addTo(markerLayer);
      m.bindPopup(`<b>${v.id}</b><br>${v.type}<br>Priority: ${v.priority}<br>Status: ${v.status}`);
    }
  });
}
function panToVehicleOnMap(v){
  initMap();
  if(v.lat && v.lng){
    map.setView([v.lat, v.lng], 15);
  } else showToast('No coordinates for this vehicle');
}

// PDF export using jsPDF
async function exportPdfReport(){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text('Traffic Management - Daily Report', 12, 16);
  doc.setFontSize(11);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 12, 26);
  const rows = vehicles.map(v => [v.id, v.type, String(v.priority), new Date(v.time).toLocaleTimeString(), v.lat?.toFixed(5)||'—', v.lng?.toFixed(5)||'—', v.status]);
  doc.autoTable({
    head:[['ID','Type','Prio','Time','Lat','Lng','Status']],
    body: rows,
    startY: 36,
    styles:{ fontSize: 9 }
  });
  doc.save(`tms_report_${new Date().toISOString().slice(0,10)}.pdf`);
}

// Simple server sync (REST)
async function syncToServer(){
  if(!window.fetch) return showToast('Fetch not available');
  try {
    const res = await fetch('/api/vehicles', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ vehicles })});
    if(res.ok) showToast('Synced to server');
    else showToast('Server error');
  } catch(e){ showToast('No server connection'); }
}

// EXPORTS / HOOKS
exportPDFBtn.addEventListener('click', exportPdfReport);
syncBtn.addEventListener('click', syncToServer);

// init render
function init(){
  renderCounts();
  renderTable();
  renderCharts();
  initMap();
}
init();
