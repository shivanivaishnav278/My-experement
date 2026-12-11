/**
 * Virtual Labs UI Controller, Presets, Observation Table, Quizzes & Feedback
 */
(function () {
    "use strict";

    /* ---------------- PRESET 3D CONFIGURATIONS ---------------- */
    const PRESETS = {
        dipole: {
            label: "3D Electric Dipole",
            charges: [
                { q: 5, x: -1.1, y: 0.0, z: 0.0 },
                { q: -5, x: 1.1, y: 0.0, z: 0.0 }
            ]
        },
        quadrupole: {
            label: "Planar Quadrupole",
            charges: [
                { q: 4, x: -1.1, y: -1.1, z: 0.0 },
                { q: -4, x: 1.1, y: -1.1, z: 0.0 },
                { q: 4, x: 1.1, y: 1.1, z: 0.0 },
                { q: -4, x: -1.1, y: 1.1, z: 0.0 }
            ]
        },
        tetrahedron: {
            label: "3D Tetrahedron",
            charges: [
                { q: 5, x: 0.0, y: 0.0, z: 1.35 },
                { q: -3, x: 1.25, y: 0.0, z: -0.65 },
                { q: -3, x: -0.62, y: 1.08, z: -0.65 },
                { q: -3, x: -0.62, y: -1.08, z: -0.65 }
            ]
        },
        ring: {
            label: "Charged Ring (3D)",
            charges: Array.from({ length: 8 }, (_, i) => {
                const a = (i * Math.PI * 2) / 8;
                return { q: 2, x: +(1.35 * Math.cos(a)).toFixed(2), y: +(1.35 * Math.sin(a)).toFixed(2), z: 0.0 };
            })
        },
        triplet: {
            label: "Asymmetric Triplet",
            charges: [
                { q: 6, x: -1.2, y: -0.6, z: 0.8 },
                { q: -3, x: 1.1, y: 0.7, z: -0.7 },
                { q: -3, x: 0.3, y: -1.1, z: -0.4 }
            ]
        },
        plates: {
            label: "Parallel Plates (3D)",
            charges: [
                { q: 3, x: -1.2, y: -0.9, z: -0.9 },
                { q: 3, x: -1.2, y: 0.9, z: -0.9 },
                { q: 3, x: -1.2, y: -0.9, z: 0.9 },
                { q: 3, x: -1.2, y: 0.9, z: 0.9 },
                { q: -3, x: 1.2, y: -0.9, z: -0.9 },
                { q: -3, x: 1.2, y: 0.9, z: -0.9 },
                { q: -3, x: 1.2, y: -0.9, z: 0.9 },
                { q: -3, x: 1.2, y: 0.9, z: 0.9 }
            ]
        }
    };

    /* ---------------- QUIZZES ---------------- */
    const PRETEST_DATA = [
        {
            q: "1. What is the SI unit of electric field intensity E?",
            options: ["Coulomb (C)", "Newton per Coulomb (N/C)", "Joule per Second (J/s)", "Tesla (T)"],
            answer: 1,
            explanation: "Electric field is defined as force per unit charge (E = F/q), so its SI unit is N/C (or V/m)."
        },
        {
            q: "2. Electric field lines always originate from _____ and terminate on _____.",
            options: ["Negative charges; positive charges", "Positive charges; negative charges", "Neutral points; conductors", "Equipotentials; infinity only"],
            answer: 1,
            explanation: "By convention, E points in the direction of force on a positive test charge: away from +q and toward -q."
        },
        {
            q: "3. Which quantity is a scalar rather than a 3D vector?",
            options: ["Electric field E(x,y,z)", "Electrostatic force F", "Electric potential V(x,y,z)", "Dipole moment p"],
            answer: 2,
            explanation: "Electric potential V is scalar work per unit charge; E is its negative spatial gradient (-grad V)."
        },
        {
            q: "4. According to the superposition principle, how is total electric potential V calculated for N charges?",
            options: ["Vector addition of V_i", "Algebraic (scalar) sum of V_i", "Product of all V_i", "Only the nearest charge contributes"],
            answer: 1,
            explanation: "Because potential is a scalar, total V(r) is the direct algebraic sum of potentials from all individual charges."
        },
        {
            q: "5. What angle do electric field lines make with equipotential surfaces?",
            options: ["0 degrees (parallel)", "45 degrees", "90 degrees (perpendicular)", "Depends on charge sign"],
            answer: 2,
            explanation: "Since dV = -E . dr = 0 along an equipotential surface, E must be orthogonal (90 deg) to the surface."
        }
    ];

    const POSTTEST_DATA = [
        {
            q: "1. At the exact midpoint between two equal positive charges (+q, +q), what is true?",
            options: ["E = 0 and V = 0", "E = 0 and V != 0", "E != 0 and V = 0", "Both E and V are infinite"],
            answer: 1,
            explanation: "The two equal fields point in opposite directions and cancel (E = 0), while both scalar potentials add positively (V > 0)."
        },
        {
            q: "2. At the perpendicular bisector (equatorial plane) of an equal-and-opposite dipole (+q, -q), the electric potential V is:",
            options: ["Maximum positive", "Maximum negative", "Zero everywhere on that plane", "Undefined"],
            answer: 2,
            explanation: "Every point on the equatorial plane is equidistant from +q and -q, so V = kq/r - kq/r = 0."
        },
        {
            q: "3. How does the far-field electric field magnitude |E| of an electric dipole decay with distance r?",
            options: ["1 / r", "1 / r^2", "1 / r^3", "1 / r^4"],
            answer: 2,
            explanation: "Dipole fields cancel partially at large r, resulting in |E| decaying as 1/r^3 (faster than a monopole's 1/r^2)."
        },
        {
            q: "4. Moving the Z-slice plane away from a planar charge ring in the XY-plane causes the equipotential contours to:",
            options: ["Become denser and stronger", "Spread out with smaller potential gradients", "Reverse their polarity", "Form straight lines everywhere"],
            answer: 1,
            explanation: "Increasing |z| increases distance r from the ring, reducing V and flattening |grad V|."
        },
        {
            q: "5. If E = -grad V, in which direction does the electric field vector always point?",
            options: ["Toward increasing electric potential", "Along an equipotential contour", "Toward steepest decrease in potential", "Parallel to the Z-axis"],
            answer: 2,
            explanation: "The negative gradient -grad V always points in the direction of fastest decrease of V."
        }
    ];

    /* ---------------- DOM REFERENCES ---------------- */
    const sidebar = document.getElementById("sidebar");
    const menuToggleBtn = document.getElementById("menuToggleBtn");
    const navLinks = document.querySelectorAll(".vl-nav-link");
    const sections = document.querySelectorAll(".vl-section");

    const canvas = document.getElementById("field3dCanvas");
    const presetSelect = document.getElementById("presetSelect");
    const chargeListEl = document.getElementById("chargeList");
    const chargeCountBadge = document.getElementById("chargeCountBadge");
    const hudConfigInfo = document.getElementById("hudConfigInfo");
    const probeReadoutEl = document.getElementById("probeReadout");

    const editorBox = document.getElementById("selectedChargeEditor");
    const editQ = document.getElementById("editQ");
    const editX = document.getElementById("editX");
    const editY = document.getElementById("editY");
    const editZ = document.getElementById("editZ");
    const editQVal = document.getElementById("editQVal");
    const editXVal = document.getElementById("editXVal");
    const editYVal = document.getElementById("editYVal");
    const editZVal = document.getElementById("editZVal");

    const probeX = document.getElementById("probeX");
    const probeY = document.getElementById("probeY");
    const probeZ = document.getElementById("probeZ");
    const probeXVal = document.getElementById("probeXVal");
    const probeYVal = document.getElementById("probeYVal");
    const probeZVal = document.getElementById("probeZVal");

    const obsTableBody = document.getElementById("obsTableBody");

    let currentConfigName = "3D Electric Dipole";
    let lastReadout = null;
    let obsRows = [];

    /* ---------------- SIMULATOR INIT ---------------- */
    const sim = new Electro3DSimulator(canvas, handleReadoutChange);

    function handleReadoutChange(data) {
        lastReadout = data;

        // Keep probe sliders synchronized when clicking on slice plane
        probeX.value = data.probe.x.toFixed(1);
        probeY.value = data.probe.y.toFixed(1);
        probeZ.value = data.probe.z.toFixed(1);
        probeXVal.textContent = `${data.probe.x.toFixed(1)} m`;
        probeYVal.textContent = `${data.probe.y.toFixed(1)} m`;
        probeZVal.textContent = `${data.probe.z.toFixed(1)} m`;

        if (data.nearCharge) {
            probeReadoutEl.innerHTML =
                `Position: (${data.probe.x.toFixed(2)}, ${data.probe.y.toFixed(2)}, ${data.probe.z.toFixed(2)}) m<br>` +
                `<span class="highlight">At/inside point charge singularity</span>`;
        } else {
            probeReadoutEl.innerHTML =
                `Position: (${data.probe.x.toFixed(2)}, ${data.probe.y.toFixed(2)}, ${data.probe.z.toFixed(2)}) m<br>` +
                `E = (${data.ex.toFixed(2)}, ${data.ey.toFixed(2)}, ${data.ez.toFixed(2)}) kN/C<br>` +
                `<span class="highlight">|E| = ${data.mag.toFixed(2)} kN/C &nbsp;|&nbsp; V = ${data.v.toFixed(2)} kV</span>`;
        }

        hudConfigInfo.textContent = `${currentConfigName} | Charges: ${data.chargeCount} | Drag to Orbit`;
    }

    /* ---------------- NAVIGATION ---------------- */
    function activateSection(sectionId) {
        sections.forEach((sec) => sec.classList.toggle("active", sec.id === sectionId));
        navLinks.forEach((btn) => btn.classList.toggle("active", btn.dataset.section === sectionId));

        if (sectionId === "simulation") {
            // Re-measure canvas once visible
            requestAnimationFrame(() => sim._resizeCanvas());
        }
    }

    navLinks.forEach((btn) => {
        btn.addEventListener("click", () => activateSection(btn.dataset.section));
    });

    document.getElementById("brandHomeLink").addEventListener("click", (e) => {
        e.preventDefault();
        activateSection("aim");
    });

    menuToggleBtn.addEventListener("click", () => {
        sidebar.classList.toggle("collapsed");
        setTimeout(() => sim._resizeCanvas(), 220);
    });

    /* ---------------- CHARGE LIST & EDITOR ---------------- */
    function refreshChargeUI() {
        const charges = sim.charges;
        chargeCountBadge.textContent = charges.length;
        chargeListEl.innerHTML = "";

        if (charges.length === 0) {
            chargeListEl.innerHTML = `<div style="padding:10px; color:#6c7a89; font-size:12.5px;">No charges placed. Load a preset or add a 3D charge above.</div>`;
            editorBox.style.display = "none";
            return;
        }

        charges.forEach((c, idx) => {
            const row = document.createElement("div");
            row.className = "charge-item" + (idx === sim.selectedChargeIndex ? " selected" : "");

            const signCls = c.q >= 0 ? "pos" : "neg";
            const signTxt = c.q >= 0 ? `+${c.q.toFixed(1)}` : c.q.toFixed(1);

            const label = document.createElement("span");
            label.innerHTML = `<span class="charge-tag ${signCls}">${signTxt} &mu;C</span> @ (${c.x.toFixed(1)}, ${c.y.toFixed(1)}, ${c.z.toFixed(1)})`;

            const delBtn = document.createElement("button");
            delBtn.className = "btn btn-sm btn-danger";
            delBtn.style.padding = "2px 7px";
            delBtn.style.fontSize = "11px";
            delBtn.textContent = "×";
            delBtn.title = "Remove charge";
            delBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                currentConfigName = "Custom 3D";
                sim.removeCharge(idx);
                refreshChargeUI();
            });

            row.addEventListener("click", () => {
                sim.selectedChargeIndex = idx;
                sim.render();
                refreshChargeUI();
            });

            row.appendChild(label);
            row.appendChild(delBtn);
            chargeListEl.appendChild(row);
        });

        const sel = charges[sim.selectedChargeIndex];
        if (sel) {
            editorBox.style.display = "block";
            editQ.value = sel.q;
            editX.value = sel.x;
            editY.value = sel.y;
            editZ.value = sel.z;
            editQVal.textContent = sel.q.toFixed(1);
            editXVal.textContent = sel.x.toFixed(1);
            editYVal.textContent = sel.y.toFixed(1);
            editZVal.textContent = sel.z.toFixed(1);
        } else {
            editorBox.style.display = "none";
        }
    }

    function bindChargeEditorSliders() {
        const updateSelected = () => {
            const idx = sim.selectedChargeIndex;
            if (idx < 0) return;
            let q = parseFloat(editQ.value);
            if (Math.abs(q) < 0.4) q = q >= 0 ? 0.5 : -0.5;
            const x = parseFloat(editX.value);
            const y = parseFloat(editY.value);
            const z = parseFloat(editZ.value);
            currentConfigName = "Custom 3D";
            sim.updateCharge(idx, { q, x, y, z });
            refreshChargeUI();
        };

        [editQ, editX, editY, editZ].forEach((el) => {
            el.addEventListener("input", updateSelected);
        });
    }

    /* ---------------- TOOLBAR & CONTROLS ---------------- */
    function loadPreset(key) {
        const preset = PRESETS[key];
        if (!preset) return;
        currentConfigName = preset.label;
        sim.setCharges(preset.charges, 0);
        refreshChargeUI();
    }

    document.getElementById("loadPresetBtn").addEventListener("click", () => {
        loadPreset(presetSelect.value);
    });

    presetSelect.addEventListener("change", () => {
        loadPreset(presetSelect.value);
    });

    document.getElementById("clearChargesBtn").addEventListener("click", () => {
        currentConfigName = "Empty Space";
        sim.setCharges([]);
        refreshChargeUI();
    });

    document.getElementById("zoomInBtn").addEventListener("click", () => sim.zoomBy(1.15));
    document.getElementById("zoomOutBtn").addEventListener("click", () => sim.zoomBy(0.87));
    document.getElementById("resetCamBtn").addEventListener("click", () => sim.resetCamera());

    document.getElementById("addChargeBtn").addEventListener("click", () => {
        let q = parseFloat(document.getElementById("addQ").value);
        const x = parseFloat(document.getElementById("addX").value);
        const y = parseFloat(document.getElementById("addY").value);
        const z = parseFloat(document.getElementById("addZ").value);

        if (!Number.isFinite(q) || Math.abs(q) < 0.1 || Math.abs(q) > 10) {
            alert("Enter a non-zero charge between -10 and +10 uC.");
            return;
        }
        if ([x, y, z].some((v) => !Number.isFinite(v) || Math.abs(v) > 2.8)) {
            alert("Coordinates (X, Y, Z) must be between -2.8 m and +2.8 m.");
            return;
        }

        currentConfigName = "Custom 3D";
        sim.addCharge(q, x, y, z);
        refreshChargeUI();
    });

    document.getElementById("addRandomBtn").addEventListener("click", () => {
        const sign = Math.random() < 0.5 ? -1 : 1;
        const q = sign * (Math.floor(Math.random() * 6) + 1);
        const randCoord = () => +(Math.random() * 3.6 - 1.8).toFixed(1);
        currentConfigName = "Custom 3D";
        sim.addCharge(q, randCoord(), randCoord(), randCoord());
        refreshChargeUI();
    });

    // Visualization checkboxes
    document.getElementById("chkFieldLines").addEventListener("change", (e) => sim.setOption("showFieldLines", e.target.checked));
    document.getElementById("chkVectors").addEventListener("change", (e) => sim.setOption("showVectors", e.target.checked));
    document.getElementById("chkSlicePlane").addEventListener("change", (e) => sim.setOption("showSlicePlane", e.target.checked));
    document.getElementById("chkContours").addEventListener("change", (e) => sim.setOption("showContours", e.target.checked));
    document.getElementById("chkAxes").addEventListener("change", (e) => sim.setOption("showAxes", e.target.checked));

    // Slice plane controls
    document.getElementById("sliceAxis").addEventListener("change", (e) => {
        sim.setOption("sliceAxis", e.target.value);
    });

    const sliceOffsetEl = document.getElementById("sliceOffset");
    const sliceOffsetValEl = document.getElementById("sliceOffsetVal");
    sliceOffsetEl.addEventListener("input", () => {
        const val = parseFloat(sliceOffsetEl.value);
        sliceOffsetValEl.textContent = `${val.toFixed(1)} m`;
        sim.setOption("sliceOffset", val);
    });

    // Probe sliders
    const updateProbeFromSliders = () => {
        sim.setProbe(parseFloat(probeX.value), parseFloat(probeY.value), parseFloat(probeZ.value));
    };
    [probeX, probeY, probeZ].forEach((el) => el.addEventListener("input", updateProbeFromSliders));

    /* ---------------- OBSERVATION TABLE ---------------- */
    function renderObsTable() {
        obsTableBody.innerHTML = "";
        if (obsRows.length === 0) {
            obsTableBody.innerHTML = `<tr><td colspan="8" style="color:#6c7a89;">No readings recorded yet. Position the 3D probe and click "Record Reading".</td></tr>`;
            return;
        }
        obsRows.forEach((r, i) => {
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td>${i + 1}</td>
                <td>${r.config}</td>
                <td>(${r.x.toFixed(2)}, ${r.y.toFixed(2)}, ${r.z.toFixed(2)})</td>
                <td>${r.ex.toFixed(2)}</td>
                <td>${r.ey.toFixed(2)}</td>
                <td>${r.ez.toFixed(2)}</td>
                <td><strong>${r.mag.toFixed(2)}</strong></td>
                <td><strong>${r.v.toFixed(2)}</strong></td>
            `;
            obsTableBody.appendChild(tr);
        });
    }

    document.getElementById("recordObsBtn").addEventListener("click", () => {
        if (!lastReadout || lastReadout.nearCharge) {
            alert("Move the 3D probe slightly away from the point charge singularity to record a valid measurement.");
            return;
        }
        obsRows.push({
            config: currentConfigName,
            x: lastReadout.probe.x,
            y: lastReadout.probe.y,
            z: lastReadout.probe.z,
            ex: lastReadout.ex,
            ey: lastReadout.ey,
            ez: lastReadout.ez,
            mag: lastReadout.mag,
            v: lastReadout.v
        });
        renderObsTable();
    });

    document.getElementById("clearObsBtn").addEventListener("click", () => {
        obsRows = [];
        renderObsTable();
    });

    document.getElementById("exportCsvBtn").addEventListener("click", () => {
        if (obsRows.length === 0) {
            alert("No observation rows to export.");
            return;
        }
        const header = "No,Configuration,x(m),y(m),z(m),Ex(kN/C),Ey(kN/C),Ez(kN/C),|E|(kN/C),V(kV)";
        const lines = obsRows.map((r, i) =>
            `${i + 1},"${r.config}",${r.x.toFixed(2)},${r.y.toFixed(2)},${r.z.toFixed(2)},${r.ex.toFixed(3)},${r.ey.toFixed(3)},${r.ez.toFixed(3)},${r.mag.toFixed(3)},${r.v.toFixed(3)}`
        );
        const blob = new Blob([header + "\n" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "3d_electrostatics_observations.csv";
        a.click();
        URL.revokeObjectURL(url);
    });

    /* ---------------- QUIZ BUILDER ---------------- */
    function buildQuiz(containerId, items, prefix) {
        const container = document.getElementById(containerId);
        container.innerHTML = "";

        items.forEach((item, qIdx) => {
            const box = document.createElement("div");
            box.className = "quiz-question";

            const p = document.createElement("p");
            p.textContent = item.q;
            box.appendChild(p);

            item.options.forEach((opt, optIdx) => {
                const label = document.createElement("label");
                label.className = "quiz-option";
                const radio = document.createElement("input");
                radio.type = "radio";
                radio.name = `${prefix}_q${qIdx}`;
                radio.value = String(optIdx);
                label.appendChild(radio);
                label.appendChild(document.createTextNode(" " + opt));
                box.appendChild(label);
            });

            const fb = document.createElement("div");
            fb.className = "quiz-feedback";
            fb.id = `${prefix}_fb${qIdx}`;
            box.appendChild(fb);

            container.appendChild(box);
        });
    }

    function gradeQuiz(items, prefix, summaryId) {
        let score = 0;
        items.forEach((item, qIdx) => {
            const checked = document.querySelector(`input[name="${prefix}_q${qIdx}"]:checked`);
            const fb = document.getElementById(`${prefix}_fb${qIdx}`);
            if (!checked) {
                fb.className = "quiz-feedback bad";
                fb.textContent = "Not answered.";
                return;
            }
            const chosen = Number(checked.value);
            if (chosen === item.answer) {
                score++;
                fb.className = "quiz-feedback ok";
                fb.textContent = "Correct! " + item.explanation;
            } else {
                fb.className = "quiz-feedback bad";
                fb.textContent = "Incorrect. " + item.explanation;
            }
        });
        document.getElementById(summaryId).textContent = `Score: ${score} / ${items.length}`;
    }

    function resetQuiz(containerId, items, prefix, summaryId) {
        buildQuiz(containerId, items, prefix);
        document.getElementById(summaryId).textContent = "";
    }

    buildQuiz("pretestContainer", PRETEST_DATA, "pre");
    buildQuiz("posttestContainer", POSTTEST_DATA, "post");

    document.getElementById("submitPretestBtn").addEventListener("click", () => gradeQuiz(PRETEST_DATA, "pre", "pretestSummary"));
    document.getElementById("resetPretestBtn").addEventListener("click", () => resetQuiz("pretestContainer", PRETEST_DATA, "pre", "pretestSummary"));
    document.getElementById("submitPosttestBtn").addEventListener("click", () => gradeQuiz(POSTTEST_DATA, "post", "posttestSummary"));
    document.getElementById("resetPosttestBtn").addEventListener("click", () => resetQuiz("posttestContainer", POSTTEST_DATA, "post", "posttestSummary"));

    /* ---------------- FEEDBACK FORM ---------------- */
    document.getElementById("feedbackForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const name = document.getElementById("fbName").value.trim();
        const rating = document.getElementById("fbRating").value;
        const comments = document.getElementById("fbComments").value.trim();
        if (!name || !rating || !comments) return;

        document.getElementById("fbStatus").textContent =
            `Thank you, ${name}! Your feedback (${rating}) has been recorded for this session.`;
        e.target.reset();
    });

    /* ---------------- INITIALIZE ---------------- */
    bindChargeEditorSliders();
    loadPreset("dipole");
})();
