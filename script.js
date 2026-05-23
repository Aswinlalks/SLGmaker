// 1. Hardcoded Appliance Catalog
const catalog = {
  "BLDC Ceiling Fan": { watts: 28, shiftable: false },
  "Standard Ceiling Fan": { watts: 75, shiftable: false },
  "LED Tube Light": { watts: 20, shiftable: false },
  "Water Heater (Geyser)": { watts: 2000, shiftable: true },
  "Washing Machine": { watts: 500, shiftable: true },
  "Iron Box": { watts: 1000, shiftable: true },
  "Air Conditioner (1.5 Ton)": { watts: 1500, shiftable: false },
  "Refrigerator": { watts: 150, shiftable: false },
  "Water Pump": { watts: 750, shiftable: true }
};

// 2. State Management
let userAppliances = [];

// 3. Initialization
document.addEventListener('DOMContentLoaded', () => {
  populateDropdown();
  loadFromLocal();
  
  // Setup Dropdown auto-fill
  document.getElementById('appliance-select').addEventListener('change', (e) => {
    const selected = catalog[e.target.value];
    if (selected) document.getElementById('watts').value = selected.watts;
  });

  // Setup Form Submit
  document.getElementById('appliance-form').addEventListener('submit', addAppliance);
});

function populateDropdown() {
  const select = document.getElementById('appliance-select');
  for (const item in catalog) {
    const option = document.createElement('option');
    option.value = item;
    option.textContent = item;
    select.appendChild(option);
  }
}

// 4. Core Logic: Add & Delete
function addAppliance(e) {
  e.preventDefault();
  
  const name = document.getElementById('appliance-select').value;
  const watts = parseFloat(document.getElementById('watts').value);
  const hours = parseFloat(document.getElementById('hours').value);
  const peakHours = parseFloat(document.getElementById('peak-hours').value);

  if (peakHours > hours) {
    alert("Peak hours cannot exceed total daily hours.");
    return;
  }

  const monthlyUnits = (watts * hours * 30) / 1000;
  const isShiftable = catalog[name] ? catalog[name].shiftable : false;

  userAppliances.push({ id: Date.now(), name, watts, hours, peakHours, monthlyUnits, isShiftable });

  saveAndRender();
  e.target.reset(); // Clear form
}

function deleteAppliance(id) {
  userAppliances = userAppliances.filter(app => app.id !== id);
  saveAndRender();
}

// 5. KSEB Calculation Engine
function calculateBill(totalUnits) {
  let bill = 0;
  let units = totalUnits;
  let fixedCharge = 0; // Simplified fixed charge base

  // Non-Telescopic Zone (> 250 units)
  if (units > 250) {
    if (units <= 300) return { amount: (units * 6.75) + 130, type: "Non-Telescopic" };
    if (units <= 350) return { amount: (units * 7.60) + 150, type: "Non-Telescopic" };
    return { amount: (units * 8.50) + 175, type: "Non-Telescopic (High)" }; 
  } 
  
  // Telescopic Zone (<= 250 units)
  if (units > 200) { bill += (units - 200) * 8.50; units = 200; fixedCharge = 115; }
  else if (units > 150) { bill += (units - 150) * 7.20; units = 150; fixedCharge = 100; }
  else if (units > 100) { bill += (units - 100) * 5.35; units = 100; fixedCharge = 75; }
  else if (units > 50)  { bill += (units - 50) * 4.25;  units = 50; fixedCharge = 55; }
  else if (units > 0)   { bill += units * 3.35; fixedCharge = 35; }

  return { amount: bill + fixedCharge, type: "Telescopic" };
}

// 6. Optimizer Logic (Time of Day - ToD Analysis)
function runOptimizer(totalUnits, baseBill) {
  const alertBox = document.getElementById('optimizer-alert');
  const alertText = document.getElementById('optimizer-text');
  
  let shiftablePeakUnits = 0;
  let shiftableNames = [];

  userAppliances.forEach(app => {
    if (app.isShiftable && app.peakHours > 0) {
      const peakUnitsMonthly = (app.watts * app.peakHours * 30) / 1000;
      shiftablePeakUnits += peakUnitsMonthly;
      if (!shiftableNames.includes(app.name)) shiftableNames.push(app.name);
    }
  });

  if (shiftablePeakUnits > 0) {
    // Approx Average Cost per Unit
    const avgCostPerUnit = baseBill / totalUnits;
    
    // KSEB Peak Penalty is approx 25% extra (125% of normal rate)
    const estimatedSavings = shiftablePeakUnits * avgCostPerUnit * 0.25;

    alertText.innerHTML = `You are running shiftable loads (<b>${shiftableNames.join(', ')}</b>) during the 6 PM - 10 PM peak window. <br>
    Moving these to daytime or late night could save you approximately <b>₹${estimatedSavings.toFixed(2)}</b> this month via ToD benefits.`;
    alertBox.classList.remove('hidden');
  } else {
    alertBox.classList.add('hidden');
  }
}

// 7. Update UI & Local Storage
function saveAndRender() {
  localStorage.setItem('ksebLoadProfile', JSON.stringify(userAppliances));
  
  const list = document.getElementById('appliance-list');
  list.innerHTML = '';
  let totalMonthlyUnits = 0;

  userAppliances.forEach(app => {
    totalMonthlyUnits += app.monthlyUnits;
    list.innerHTML += `
      <tr>
        <td>${app.name}</td>
        <td>${app.watts} W</td>
        <td>${app.hours}h</td>
        <td>${app.peakHours}h</td>
        <td>${app.monthlyUnits.toFixed(2)}</td>
        <td><button class="btn btn-delete" onclick="deleteAppliance(${app.id})">Remove</button></td>
      </tr>
    `;
  });

  document.getElementById('total-units').innerHTML = `${totalMonthlyUnits.toFixed(2)} <small>kWh</small>`;
  
  if (totalMonthlyUnits > 0) {
    const calculation = calculateBill(totalMonthlyUnits);
    document.getElementById('total-bill').innerText = `₹${calculation.amount.toFixed(2)}`;
    
    const badge = document.getElementById('tariff-type');
    badge.innerText = calculation.type;
    badge.className = `badge ${calculation.type.includes('Non') ? 'danger' : 'success'}`;

    runOptimizer(totalMonthlyUnits, calculation.amount);
  } else {
    document.getElementById('total-bill').innerText = `₹0`;
    document.getElementById('tariff-type').innerText = `N/A`;
    document.getElementById('tariff-type').className = `badge`;
    document.getElementById('optimizer-alert').classList.add('hidden');
  }
}

function loadFromLocal() {
  const saved = localStorage.getItem('ksebLoadProfile');
  if (saved) {
    userAppliances = JSON.parse(saved);
    saveAndRender();
  }
}