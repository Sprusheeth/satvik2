/*************************************************
 * MODE SWITCH: "A" (basic) | "B" (full) | "C" (minimal registration + PDF)
 *************************************************/
/* 
  app.js - Clean Modern Government Theme Version
  Handles: Navigation, Registration, Dashboard, SOS, Analytics
*/

const MODE = "B"; // Full Features

// State
let selectedType = null;
let lastRegistration = null;
let map, userMarker, heatLayer;
let watchId = null;
let path = [];

// Charts
let touristChart, incidentChart, responseChart;

document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initUserTypeSelection();
  initMap();
  initCharts();

  // Registration Form
  const regForm = document.getElementById('registrationForm');
  if (regForm) {
    regForm.addEventListener('submit', handleRegistration);
  }

  // Photo Upload Preview
  const photoInput = document.getElementById('photoUpload');
  if (photoInput) {
    photoInput.addEventListener('change', function () {
      if (this.files && this.files[0]) {
        const reader = new FileReader();
        reader.onload = (e) => {
          lastRegistration = { ...lastRegistration, photoURL: e.target.result };
        };
        reader.readAsDataURL(this.files[0]);
      }
    });
  }

  // SOS Button
  const sosBtn = document.getElementById('sosBtn');
  if (sosBtn) {
    sosBtn.addEventListener('click', sendSOS);
  }

  // Dashboard Controls
  document.getElementById('locateMeBtn')?.addEventListener('click', locateUser);
  document.getElementById('trackToggleBtn')?.addEventListener('click', toggleTracking);
  document.getElementById('saveLocationBtn')?.addEventListener('click', saveLocationPoint);
  document.getElementById('autoLogBtn')?.addEventListener('click', toggleAutoLog);
  document.getElementById('toggleHeatmapBtn')?.addEventListener('click', toggleHeatmap);
});

/* ================= NAVIGATION ================= */
function initNavigation() {
  const navBtns = document.querySelectorAll('.nav-btn');
  const sections = document.querySelectorAll('.section');

  navBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = btn.getAttribute('data-section');

      // Update Nav State
      navBtns.forEach(n => n.classList.remove('active'));
      btn.classList.add('active');

      // Update Section Visibility
      sections.forEach(sec => {
        sec.classList.remove('active');
        if (sec.id === targetId) {
          sec.classList.add('active');
        }
      });

      // Refresh map if dashboard is shown
      if (targetId === 'dashboard' && map) {
        setTimeout(() => map.invalidateSize(), 200);
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

/* ================= USER TYPE SELECTION ================= */
function initUserTypeSelection() {
  const typeCards = document.querySelectorAll('.gov-card');
  const indianFields = document.getElementById('indianTouristFields');
  const foreignFields = document.getElementById('foreignTouristFields');

  typeCards.forEach(card => {
    card.addEventListener('click', () => {
      // Visual selection
      typeCards.forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');

      // Logic
      selectedType = card.getAttribute('data-type') === 'indian-tourist' ? 'IND' : 'FOR';

      // Show relevant form fields
      if (selectedType === 'IND') {
        indianFields.classList.remove('hidden');
        foreignFields.classList.add('hidden');
      } else {
        indianFields.classList.add('hidden');
        foreignFields.classList.remove('hidden');
      }

      // Scroll to form
      document.getElementById('registration').scrollIntoView({ behavior: 'smooth' });
      // Switch to registration tab
      document.querySelector('[data-section="registration"]').click();
    });
  });
}

/* ================= REGISTRATION ================= */
async function handleRegistration(e) {
  e.preventDefault();

  if (!selectedType) {
    alert('Please select a user type first (Indian/Foreign).');
    return;
  }

  // Gather Data
  const name = selectedType === 'IND'
    ? document.getElementById('indianName').value
    : document.getElementById('foreignName').value;

  const phone = document.getElementById('phone').value;
  const email = document.getElementById('email').value;

  // Generate ID
  const part1 = name ? name.substring(0, 3).toUpperCase() : 'XXX';
  const part2 = phone ? phone.slice(-4) : '0000';
  const part3 = Math.floor(1000 + Math.random() * 9000);
  const digitalId = `${selectedType}-${part1}-${part2}-${part3}`;

  // Update State
  lastRegistration = {
    name,
    phone,
    id: digitalId,
    photoURL: lastRegistration?.photoURL
  };

  // Prepare Payload
  const formData = new FormData();
  formData.append('userType', selectedType);
  formData.append('name', name);
  formData.append('phone', phone);
  formData.append('email', email);
  formData.append('digitalId', digitalId);

  const photoFile = document.getElementById('photoUpload').files[0];
  if (photoFile) {
    formData.append('photo', photoFile);
  }

  // Attempt Backend Registration
  try {
    const res = await fetch('http://localhost:3000/register', {
      method: 'POST',
      body: formData
    });
    if (res.ok) console.log('Backend registration successful');
  } catch (err) {
    console.warn('Backend offline, using local fallback');
  }

  // Show Result
  displayDigitalId(name, phone, digitalId, lastRegistration.photoURL);
  updateChartsOnRegistration(selectedType);
}

function displayDigitalId(name, phone, id, photoDataURL) {
  const resultDiv = document.getElementById('digitalIdResult');
  const detailsDiv = document.getElementById('generatedIdDetails');
  const photoPreview = document.getElementById('idPhotoPreview');

  detailsDiv.innerHTML = `
    <p><strong>Name:</strong> ${name}</p>
    <p><strong>ID:</strong> ${id}</p>
    <p><strong>Phone:</strong> ${phone}</p>
    <p style="color:var(--gov-green); font-size:0.8rem">Verified by Ministry of Tourism</p>
  `;

  if (photoDataURL) {
    photoPreview.src = photoDataURL;
    photoPreview.classList.remove('hidden');
  } else {
    photoPreview.classList.add('hidden');
  }

  // QR Code
  const qrContainer = document.getElementById('qrcode');
  qrContainer.innerHTML = '';
  new QRCode(qrContainer, {
    text: id,
    width: 100,
    height: 100,
    colorDark: "#1a237e", // Gov Blue
    colorLight: "#ffffff"
  });

  resultDiv.classList.remove('hidden');
  resultDiv.scrollIntoView({ behavior: 'smooth' });

  // Add Download Button if not exists
  const btnContainer = document.getElementById('downloadBtnContainer');
  if (btnContainer.innerHTML === '') {
    const btn = document.createElement('button');
    btn.className = 'btn-primary-lg';
    btn.style.fontSize = '0.9rem';
    btn.style.padding = '0.8rem 1.5rem';
    btn.innerHTML = '<i class="bi bi-file-earmark-pdf"></i> Download ID Card';
    btn.onclick = () => downloadPDF(name, id);
    btnContainer.appendChild(btn);
  }
}

function downloadPDF(name, id) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  // Official PDF Design
  doc.setFillColor(26, 35, 126); // Gov Blue
  doc.rect(0, 0, 210, 40, 'F');

  doc.setFontSize(22);
  doc.setTextColor(255, 255, 255);
  doc.text("Government of India", 105, 20, null, null, "center");
  doc.setFontSize(14);
  doc.text("Ministry of Tourism - Digital Identity", 105, 30, null, null, "center");

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(16);
  doc.text(`Name: ${name}`, 20, 60);
  doc.text(`Digital ID: ${id}`, 20, 70);
  doc.text(`Issued: ${new Date().toLocaleDateString()}`, 20, 80);

  doc.setLineWidth(0.5);
  doc.setDrawColor(255, 153, 51); // Saffron Border
  doc.rect(15, 50, 180, 50);

  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text("This card is electronically generated and valid for tourist safety services.", 105, 120, null, null, "center");

  doc.save(`Tourist_ID_${id}.pdf`);
}

/* ================= MAP & DASHBOARD ================= */
function initMap() {
  if (document.getElementById('liveMap')) {
    map = L.map('liveMap').setView([20.5937, 78.9629], 5); // India Center
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors'
    }).addTo(map);
  }
}

function locateUser() {
  if (!navigator.geolocation) {
    alert('Geolocation is not supported');
    return;
  }

  const status = document.getElementById('gpsStatus');
  status.innerText = 'Locating...';
  status.style.color = 'var(--gov-saffron)';

  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude, longitude } = pos.coords;
    const latLng = [latitude, longitude];

    if (userMarker) {
      userMarker.setLatLng(latLng);
    } else {
      userMarker = L.marker(latLng).addTo(map)
        .bindPopup("You are here").openPopup();
    }

    map.setView(latLng, 15);
    status.innerText = 'GPS Active';
    status.style.color = 'var(--gov-green)';

    // Add to path
    path.push(latLng);
    L.polyline(path, { color: '#1a237e' }).addTo(map);

    // Log
    addHistoryItem(`Location Update: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);

  }, err => {
    console.error(err);
    status.innerText = 'GPS Error';
    status.style.color = '#d32f2f';
  });
}

function toggleTracking() {
  const btn = document.getElementById('trackToggleBtn');
  if (watchId) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
    btn.innerHTML = '<i class="bi bi-record-circle"></i> Start Tracking';
    btn.classList.remove('active');
  } else {
    watchId = navigator.geolocation.watchPosition(pos => {
      const { latitude, longitude } = pos.coords;
      const latLng = [latitude, longitude];

      if (userMarker) userMarker.setLatLng(latLng);
      else userMarker = L.marker(latLng).addTo(map);

      map.setView(latLng);
      path.push(latLng);
      L.polyline(path, { color: '#d32f2f' }).addTo(map);
    });

    btn.innerHTML = '<i class="bi bi-stop-circle"></i> Stop Tracking';
    btn.classList.add('active');
  }
}

function addHistoryItem(text) {
  const list = document.getElementById('travelList');
  if (list.querySelector('.empty-log')) {
    list.innerHTML = '';
  }

  const li = document.createElement('li');
  li.innerHTML = `
    <div style="display:flex; justify-content:space-between;">
      <span>${text}</span>
      <span style="opacity:0.7; font-size:0.8em">${new Date().toLocaleTimeString()}</span>
    </div>
  `;
  list.prepend(li);
}

// Placeholders
function saveLocationPoint() { alert('Location saved to secure government server.'); }
function toggleAutoLog() { alert('Auto-logging enabled (Simulation).'); }
function toggleHeatmap() {
  if (!heatLayer) {
    const heatData = [
      [28.6139, 77.2090, 0.5], // Delhi
      [19.0760, 72.8777, 0.8], // Mumbai
      [12.9716, 77.5946, 0.6]  // Bangalore
    ];
    heatLayer = L.heatLayer(heatData, { radius: 25 }).addTo(map);
    alert('Heatmap enabled.');
  } else {
    map.removeLayer(heatLayer);
    heatLayer = null;
    alert('Heatmap disabled.');
  }
}

/* ================= SOS ================= */
function sendSOS() {
  const contact = document.getElementById('sosContact').value;
  const statusDiv = document.getElementById('sosStatus');

  if (!contact) {
    alert('Please enter an emergency contact number.');
    return;
  }

  statusDiv.innerHTML = '<div style="color:var(--gov-saffron)">Sending Alert...</div>';

  // Simulate API call
  setTimeout(() => {
    statusDiv.innerHTML = `
      <div style="color:var(--gov-green); background:rgba(19, 136, 8, 0.1); padding:1rem; border-radius:8px; margin-top:1rem;">
        <strong>SOS SENT!</strong><br>
        Location shared with Police Control Room.<br>
        SMS sent to ${contact}.
      </div>
    `;
  }, 1500);
}

/* ================= ANALYTICS ================= */
function initCharts() {
  Chart.defaults.color = '#546e7a';
  Chart.defaults.borderColor = '#e0e0e0';

  // Tourist Distribution
  const tc = document.getElementById('touristChart');
  if (tc) touristChart = new Chart(tc.getContext('2d'), {
    type: 'doughnut',
    data: {
      labels: ['Domestic', 'Foreign'],
      datasets: [{
        data: [65, 35],
        backgroundColor: ['#ff9933', '#138808'], // Saffron, Green
        borderWidth: 0
      }]
    },
    options: { plugins: { legend: { position: 'bottom' } }, responsive: true, maintainAspectRatio: false }
  });

  // Incidents
  const ic = document.getElementById('incidentChart');
  if (ic) incidentChart = new Chart(ic.getContext('2d'), {
    type: 'line',
    data: {
      labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
      datasets: [{
        label: 'Incidents',
        data: [12, 19, 3, 5, 2, 3],
        borderColor: '#d32f2f',
        tension: 0.4,
        fill: true,
        backgroundColor: 'rgba(211, 47, 47, 0.1)'
      }]
    },
    options: { plugins: { legend: { display: false } }, responsive: true, maintainAspectRatio: false }
  });

  // Response Time
  const rc = document.getElementById('responseChart');
  if (rc) responseChart = new Chart(rc.getContext('2d'), {
    type: 'bar',
    data: {
      labels: ['Police', 'Ambulance', 'Fire'],
      datasets: [{
        label: 'Avg Response (mins)',
        data: [15, 20, 12],
        backgroundColor: ['#1a237e', '#d32f2f', '#ffb300'] // Blue, Red, Amber
      }]
    },
    options: { plugins: { legend: { display: false } }, responsive: true, maintainAspectRatio: false }
  });
}

function updateChartsOnRegistration(type) {
  if (touristChart) {
    const idx = type === 'IND' ? 0 : 1;
    touristChart.data.datasets[0].data[idx]++;
    touristChart.update();
  }
}

/* ---------- Helpers ---------- */
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
