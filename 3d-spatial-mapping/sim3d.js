/**
 * 3D Electrostatic Field & Potential Spatial Mapping Engine
 * Pure HTML5 Canvas + Perspective 3D Projection + RK4 Streamlines + Marching Squares Contours
 * Units: Coordinates in meters ([-3, +3] m), Charge q in microcoulombs (uC)
 * Resulting E in kN/C, V in kV (since k_e = 8.98755 x 10^9 N*m^2/C^2).
 */

(function (global) {
    "use strict";

    const K_E = 8.98755; // kN*m^2 / (C * uC) -> V in kV, E in kN/C
    const BOUND = 3.0;   // Spatial domain [-3, +3] m
    const CONTOUR_LEVELS = [-40, -20, -10, -5, -2, 2, 5, 10, 20, 40];

    class Electro3DSimulator {
        constructor(canvas, onReadoutChange) {
            this.canvas = canvas;
            this.ctx = canvas.getContext("2d");
            this.onReadoutChange = onReadoutChange || function () {};

            this.charges = [];
            this.selectedChargeIndex = -1;

            // 3D Probe coordinates (m)
            this.probe = { x: 0.6, y: 0.4, z: 0.0 };

            // Camera state (Z-up spherical orbit)
            this.camera = {
                yaw: 0.68,
                pitch: 0.46,
                zoom: 1.0,
                dist: 11.5
            };

            // Visualization options
            this.options = {
                showFieldLines: true,
                showVectors: false,
                showSlicePlane: true,
                showContours: true,
                showAxes: true,
                sliceAxis: "z",   // 'z' (XY plane), 'y' (XZ plane), 'x' (YZ plane)
                sliceOffset: 0.0  // [-2.5, +2.5] m
            };

            this._streamlinesCache = [];
            this._cacheDirty = true;
            this._isDragging = false;
            this._dragMoved = false;
            this._lastPointer = { x: 0, y: 0 };

            this._bindEvents();
            this._resizeCanvas();
            window.addEventListener("resize", () => this._resizeCanvas());
        }

        /* ---------------- PHYSICS CORE ---------------- */

        /**
         * Evaluates electric field vector (kN/C) and potential (kV) at (x, y, z).
         * @param {number} x
         * @param {number} y
         * @param {number} z
         * @param {number} softening2 Squared softening distance for singularity stability
         */
        evaluateAt(x, y, z, softening2 = 0.0) {
            let ex = 0, ey = 0, ez = 0, v = 0;
            let nearCharge = false;

            for (let i = 0; i < this.charges.length; i++) {
                const c = this.charges[i];
                const dx = x - c.x;
                const dy = y - c.y;
                const dz = z - c.z;
                const r2 = dx * dx + dy * dy + dz * dz;
                if (r2 < 0.0025) {
                    nearCharge = true;
                }
                const r2s = r2 + softening2;
                const r = Math.sqrt(r2s);
                if (r < 1e-6) continue;

                const invR3 = (K_E * c.q) / (r2s * r);
                ex += invR3 * dx;
                ey += invR3 * dy;
                ez += invR3 * dz;
                v += (K_E * c.q) / r;
            }

            const mag = Math.sqrt(ex * ex + ey * ey + ez * ez);
            return { ex, ey, ez, mag, v, nearCharge };
        }

        /**
         * Normalized direction vector along E (or -E if sign < 0) for RK4 integration.
         */
        _fieldDir(x, y, z, sign) {
            const { ex, ey, ez, mag } = this.evaluateAt(x, y, z, 0.004);
            if (mag < 1e-6) return null;
            const s = sign / mag;
            return { dx: ex * s, dy: ey * s, dz: ez * s };
        }

        /* ---------------- 3D FIELD LINE TRACING (RK4) ---------------- */

        _fibonacciSphere(count, radius) {
            const pts = [];
            const goldenAngle = Math.PI * (3 - Math.sqrt(5));
            for (let i = 0; i < count; i++) {
                const y = 1 - (i / Math.max(1, count - 1)) * 2;
                const r = Math.sqrt(Math.max(0, 1 - y * y));
                const theta = goldenAngle * i;
                pts.push({
                    x: Math.cos(theta) * r * radius,
                    y: Math.sin(theta) * r * radius,
                    z: y * radius
                });
            }
            return pts;
        }

        _traceStreamline(start, sign) {
            const stepSize = 0.085;
            const maxSteps = 160;
            const pts = [{ x: start.x, y: start.y, z: start.z }];
            let x = start.x, y = start.y, z = start.z;
            let terminatedOnOpposite = false;

            for (let step = 0; step < maxSteps; step++) {
                const k1 = this._fieldDir(x, y, z, sign);
                if (!k1) break;

                const k2 = this._fieldDir(
                    x + 0.5 * stepSize * k1.dx,
                    y + 0.5 * stepSize * k1.dy,
                    z + 0.5 * stepSize * k1.dz,
                    sign
                );
                if (!k2) break;

                const k3 = this._fieldDir(
                    x + 0.5 * stepSize * k2.dx,
                    y + 0.5 * stepSize * k2.dy,
                    z + 0.5 * stepSize * k2.dz,
                    sign
                );
                if (!k3) break;

                const k4 = this._fieldDir(
                    x + stepSize * k3.dx,
                    y + stepSize * k3.dy,
                    z + stepSize * k3.dz,
                    sign
                );
                if (!k4) break;

                x += (stepSize / 6) * (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx);
                y += (stepSize / 6) * (k1.dy + 2 * k2.dy + 2 * k3.dy + k4.dy);
                z += (stepSize / 6) * (k1.dz + 2 * k2.dz + 2 * k3.dz + k4.dz);

                pts.push({ x, y, z });

                // Stop outside bounding volume
                if (Math.abs(x) > BOUND + 0.25 || Math.abs(y) > BOUND + 0.25 || Math.abs(z) > BOUND + 0.25) {
                    break;
                }

                // Stop when arriving near an opposite-sign charge
                let hitOpposite = false;
                for (let i = 0; i < this.charges.length; i++) {
                    const c = this.charges[i];
                    if ((sign > 0 && c.q < 0) || (sign < 0 && c.q > 0)) {
                        const d2 = (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2;
                        if (d2 < 0.04) {
                            pts.push({ x: c.x, y: c.y, z: c.z });
                            hitOpposite = true;
                            terminatedOnOpposite = true;
                            break;
                        }
                    }
                }
                if (hitOpposite) break;
            }

            return { pts, sign, terminatedOnOpposite };
        }

        _rebuildStreamlines() {
            this._streamlinesCache = [];
            if (this.charges.length === 0) {
                this._cacheDirty = false;
                return;
            }

            const totalCharges = this.charges.length;
            const scaleFactor = totalCharges > 6 ? 0.55 : totalCharges > 3 ? 0.75 : 1.0;
            const hasPositive = this.charges.some((c) => c.q > 0);

            for (let i = 0; i < this.charges.length; i++) {
                const c = this.charges[i];
                const rawCount = Math.round((8 + 2.2 * Math.abs(c.q)) * scaleFactor);
                const count = Math.max(8, Math.min(26, rawCount));
                const seeds = this._fibonacciSphere(count, 0.21);

                if (c.q > 0) {
                    for (const s of seeds) {
                        const line = this._traceStreamline(
                            { x: c.x + s.x, y: c.y + s.y, z: c.z + s.z },
                            1
                        );
                        if (line.pts.length > 2) {
                            this._streamlinesCache.push(line);
                        }
                    }
                } else if (c.q < 0) {
                    for (const s of seeds) {
                        const line = this._traceStreamline(
                            { x: c.x + s.x, y: c.y + s.y, z: c.z + s.z },
                            -1
                        );
                        // Avoid duplicating interior dipole lines if already traced from +q
                        if (line.pts.length > 2 && (!hasPositive || !line.terminatedOnOpposite)) {
                            // Reverse points so directional arrowheads always point along +E
                            line.pts.reverse();
                            this._streamlinesCache.push(line);
                        }
                    }
                }
            }

            this._cacheDirty = false;
        }

        /* ---------------- 3D CAMERA & PROJECTION ---------------- */

        _toCamera(x, y, z) {
            const cy = Math.cos(this.camera.yaw);
            const sy = Math.sin(this.camera.yaw);
            const cp = Math.cos(this.camera.pitch);
            const sp = Math.sin(this.camera.pitch);

            const x1 = x * cy - y * sy;
            const y1 = x * sy + y * cy;
            const z1 = z;

            const xc = x1;
            const yc = z1 * cp + y1 * sp;
            const zc = y1 * cp - z1 * sp;

            return { xc, yc, zc };
        }

        project(x, y, z) {
            const { xc, yc, zc } = this._toCamera(x, y, z);
            const d = this.camera.dist / this.camera.zoom;
            const persp = d / Math.max(1.2, d + zc);
            const baseScale = Math.min(this.width, this.height) * 0.132 * this.camera.zoom;

            return {
                sx: this.width * 0.5 + xc * baseScale * persp,
                sy: this.height * 0.52 - yc * baseScale * persp,
                depth: zc,
                persp
            };
        }

        /**
         * Ray-intersects screen click (mx, my) against the active spatial slice plane.
         */
        _screenToSlicePoint(mx, my) {
            const axis = this.options.sliceAxis;
            const offset = this.options.sliceOffset;
            const baseScale = Math.min(this.width, this.height) * 0.132 * this.camera.zoom;
            const d = this.camera.dist / this.camera.zoom;

            // Ray-march / Newton refinement in plane coordinates (u, v) in [-BOUND, BOUND]
            // Start with orthographic inverse estimate, refine 6 iterations using perspective projection
            let u = 0, v = 0;

            const makePoint = (uu, vv) => {
                if (axis === "z") return { x: uu, y: vv, z: offset };
                if (axis === "y") return { x: uu, y: offset, z: vv };
                return { x: offset, y: uu, z: vv };
            };

            for (let iter = 0; iter < 8; iter++) {
                const p0 = makePoint(u, v);
                const s0 = this.project(p0.x, p0.y, p0.z);
                const errX = mx - s0.sx;
                const errY = my - s0.sy;
                if (Math.hypot(errX, errY) < 0.5) break;

                const eps = 0.05;
                const pu = makePoint(u + eps, v);
                const su = this.project(pu.x, pu.y, pu.z);
                const pv = makePoint(u, v + eps);
                const sv = this.project(pv.x, pv.y, pv.z);

                const j11 = (su.sx - s0.sx) / eps;
                const j12 = (sv.sx - s0.sx) / eps;
                const j21 = (su.sy - s0.sy) / eps;
                const j22 = (sv.sy - s0.sy) / eps;

                const det = j11 * j22 - j12 * j21;
                if (Math.abs(det) < 1e-6) break;

                u += (errX * j22 - errY * j12) / det;
                v += (j11 * errY - j21 * errX) / det;
            }

            if (Math.abs(u) <= BOUND && Math.abs(v) <= BOUND) {
                return makePoint(
                    Math.round(u * 20) / 20,
                    Math.round(v * 20) / 20
                );
            }
            return null;
        }

        /* ---------------- RENDER PIPELINE ---------------- */

        _potentialColor(v) {
            // Smooth diverging colormap: blue (-V) -> dark slate (0) -> orange-red (+V)
            const norm = Math.tanh(v / 22);
            if (norm >= 0) {
                const r = Math.round(24 + norm * 228);
                const g = Math.round(36 + norm * 42);
                const b = Math.round(56 - norm * 24);
                const a = 0.14 + norm * 0.44;
                return `rgba(${r},${g},${b},${a.toFixed(3)})`;
            } else {
                const k = -norm;
                const r = Math.round(24 - k * 8);
                const g = Math.round(36 + k * 78);
                const b = Math.round(56 + k * 195);
                const a = 0.14 + k * 0.44;
                return `rgba(${r},${g},${b},${a.toFixed(3)})`;
            }
        }

        _slicePoint(axis, offset, u, v) {
            if (axis === "z") return { x: u, y: v, z: offset };
            if (axis === "y") return { x: u, y: offset, z: v };
            return { x: offset, y: u, z: v };
        }

        _buildSlicePrimitives(items) {
            const N = 34;
            const axis = this.options.sliceAxis;
            const offset = this.options.sliceOffset;
            const step = (2 * BOUND) / N;

            // Compute scalar potential grid
            const gridV = Array.from({ length: N + 1 }, () => new Float32Array(N + 1));
            const gridP = Array.from({ length: N + 1 }, () => new Array(N + 1));

            for (let i = 0; i <= N; i++) {
                const u = -BOUND + i * step;
                for (let j = 0; j <= N; j++) {
                    const v = -BOUND + j * step;
                    const pt = this._slicePoint(axis, offset, u, v);
                    gridV[i][j] = this.evaluateAt(pt.x, pt.y, pt.z, 0.04).v;
                    gridP[i][j] = this.project(pt.x, pt.y, pt.z);
                }
            }

            // Heatmap quads
            for (let i = 0; i < N; i++) {
                for (let j = 0; j < N; j++) {
                    const p00 = gridP[i][j];
                    const p10 = gridP[i + 1][j];
                    const p11 = gridP[i + 1][j + 1];
                    const p01 = gridP[i][j + 1];
                    const avgV = 0.25 * (gridV[i][j] + gridV[i + 1][j] + gridV[i + 1][j + 1] + gridV[i][j + 1]);
                    const depth = 0.25 * (p00.depth + p10.depth + p11.depth + p01.depth) + 0.05;

                    items.push({
                        type: "quad",
                        depth,
                        pts: [p00, p10, p11, p01],
                        fill: this._potentialColor(avgV)
                    });
                }
            }

            // Equipotential contour segments via Marching Squares
            if (this.options.showContours && this.charges.length > 0) {
                for (const level of CONTOUR_LEVELS) {
                    const color = level > 0 ? "rgba(255, 190, 120, 0.78)" : "rgba(120, 210, 255, 0.78)";
                    for (let i = 0; i < N; i++) {
                        for (let j = 0; j < N; j++) {
                            const v0 = gridV[i][j];
                            const v1 = gridV[i + 1][j];
                            const v2 = gridV[i + 1][j + 1];
                            const v3 = gridV[i][j + 1];

                            const crossings = [];
                            const checkEdge = (va, vb, pa, pb) => {
                                if ((va < level && vb >= level) || (vb < level && va >= level)) {
                                    const t = (level - va) / (vb - va);
                                    crossings.push({
                                        sx: pa.sx + t * (pb.sx - pa.sx),
                                        sy: pa.sy + t * (pb.sy - pa.sy),
                                        depth: pa.depth + t * (pb.depth - pa.depth)
                                    });
                                }
                            };

                            checkEdge(v0, v1, gridP[i][j], gridP[i + 1][j]);
                            checkEdge(v1, v2, gridP[i + 1][j], gridP[i + 1][j + 1]);
                            checkEdge(v2, v3, gridP[i + 1][j + 1], gridP[i][j + 1]);
                            checkEdge(v3, v0, gridP[i][j + 1], gridP[i][j]);

                            if (crossings.length >= 2) {
                                items.push({
                                    type: "line",
                                    depth: 0.5 * (crossings[0].depth + crossings[1].depth) + 0.02,
                                    a: crossings[0],
                                    b: crossings[1],
                                    color,
                                    width: 1.15
                                });
                            }
                            if (crossings.length === 4) {
                                items.push({
                                    type: "line",
                                    depth: 0.5 * (crossings[2].depth + crossings[3].depth) + 0.02,
                                    a: crossings[2],
                                    b: crossings[3],
                                    color,
                                    width: 1.15
                                });
                            }
                        }
                    }
                }
            }

            // Slice plane border frame
            const c0 = this._slicePoint(axis, offset, -BOUND, -BOUND);
            const c1 = this._slicePoint(axis, offset, BOUND, -BOUND);
            const c2 = this._slicePoint(axis, offset, BOUND, BOUND);
            const c3 = this._slicePoint(axis, offset, -BOUND, BOUND);
            const pc = [c0, c1, c2, c3].map((p) => this.project(p.x, p.y, p.z));
            for (let k = 0; k < 4; k++) {
                const a = pc[k];
                const b = pc[(k + 1) % 4];
                items.push({
                    type: "line",
                    depth: 0.5 * (a.depth + b.depth),
                    a,
                    b,
                    color: "rgba(94, 234, 212, 0.65)",
                    width: 1.5
                });
            }
        }

        _drawBoundingBox() {
            const ctx = this.ctx;
            const corners = [
                [-BOUND, -BOUND, -BOUND], [BOUND, -BOUND, -BOUND],
                [BOUND, BOUND, -BOUND], [-BOUND, BOUND, -BOUND],
                [-BOUND, -BOUND, BOUND], [BOUND, -BOUND, BOUND],
                [BOUND, BOUND, BOUND], [-BOUND, BOUND, BOUND]
            ].map(([x, y, z]) => this.project(x, y, z));

            const edges = [
                [0, 1], [1, 2], [2, 3], [3, 0],
                [4, 5], [5, 6], [6, 7], [7, 4],
                [0, 4], [1, 5], [2, 6], [3, 7]
            ];

            ctx.save();
            ctx.strokeStyle = "rgba(130, 175, 215, 0.22)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (const [i, j] of edges) {
                ctx.moveTo(corners[i].sx, corners[i].sy);
                ctx.lineTo(corners[j].sx, corners[j].sy);
            }
            ctx.stroke();

            // Subtle floor reference grid at z = -BOUND
            ctx.strokeStyle = "rgba(130, 175, 215, 0.1)";
            ctx.beginPath();
            for (let g = -2; g <= 2; g++) {
                const a1 = this.project(g, -BOUND, -BOUND);
                const b1 = this.project(g, BOUND, -BOUND);
                ctx.moveTo(a1.sx, a1.sy);
                ctx.lineTo(b1.sx, b1.sy);

                const a2 = this.project(-BOUND, g, -BOUND);
                const b2 = this.project(BOUND, g, -BOUND);
                ctx.moveTo(a2.sx, a2.sy);
                ctx.lineTo(b2.sx, b2.sy);
            }
            ctx.stroke();
            ctx.restore();
        }

        _drawAxes(items) {
            const origin = this.project(0, 0, 0);
            const axes = [
                { p: [3.35, 0, 0], label: "+X (m)", color: "#ff7b7b" },
                { p: [0, 3.35, 0], label: "+Y (m)", color: "#7ce89e" },
                { p: [0, 0, 3.35], label: "+Z (m)", color: "#7ec8ff" }
            ];

            for (const ax of axes) {
                const tip = this.project(ax.p[0], ax.p[1], ax.p[2]);
                items.push({
                    type: "line",
                    depth: 0.5 * (origin.depth + tip.depth),
                    a: origin,
                    b: tip,
                    color: ax.color,
                    width: 1.6,
                    label: ax.label
                });
            }
        }

        _drawFieldLines(items) {
            if (this._cacheDirty) {
                this._rebuildStreamlines();
            }

            for (const line of this._streamlinesCache) {
                const pts = line.pts;
                const proj = pts.map((p) => this.project(p.x, p.y, p.z));

                for (let i = 0; i < proj.length - 1; i++) {
                    const a = proj[i];
                    const b = proj[i + 1];
                    const isArrow = i === Math.floor(proj.length * 0.35) || i === Math.floor(proj.length * 0.7);
                    items.push({
                        type: "line",
                        depth: 0.5 * (a.depth + b.depth),
                        a,
                        b,
                        color: "rgba(255, 214, 102, 0.85)",
                        width: 1.35,
                        arrow: isArrow
                    });
                }
            }
        }

        _drawVectorGrid(items) {
            const coords = [-2.1, -1.05, 0, 1.05, 2.1];
            for (const x of coords) {
                for (const y of coords) {
                    for (const z of coords) {
                        const { ex, ey, ez, mag } = this.evaluateAt(x, y, z, 0.02);
                        if (mag < 0.15) continue;

                        // Skip inside charge sphere
                        const tooClose = this.charges.some((c) => Math.hypot(x - c.x, y - c.y, z - c.z) < 0.42);
                        if (tooClose) continue;

                        const len = Math.min(0.42, 0.16 + 0.08 * Math.log10(1 + mag));
                        const ux = (ex / mag) * len;
                        const uy = (ey / mag) * len;
                        const uz = (ez / mag) * len;

                        const a = this.project(x - ux * 0.4, y - uy * 0.4, z - uz * 0.4);
                        const b = this.project(x + ux * 0.6, y + uy * 0.6, z + uz * 0.6);

                        const heat = Math.min(1, Math.log10(1 + mag) / 2.2);
                        const r = Math.round(70 + heat * 185);
                        const g = Math.round(215 - heat * 90);
                        const bl = Math.round(255 - heat * 195);

                        items.push({
                            type: "line",
                            depth: 0.5 * (a.depth + b.depth),
                            a,
                            b,
                            color: `rgba(${r},${g},${bl},0.88)`,
                            width: 1.6,
                            arrow: true
                        });
                    }
                }
            }
        }

        _drawChargesAndProbe(items) {
            this.charges.forEach((c, idx) => {
                const p = this.project(c.x, c.y, c.z);
                const radius = (9 + Math.min(9, Math.abs(c.q) * 0.9)) * p.persp;
                items.push({
                    type: "sphere",
                    depth: p.depth,
                    sx: p.sx,
                    sy: p.sy,
                    radius,
                    q: c.q,
                    selected: idx === this.selectedChargeIndex
                });
            });

            // 3D Probe sensor
            const pp = this.project(this.probe.x, this.probe.y, this.probe.z);
            items.push({
                type: "probe",
                depth: pp.depth - 0.02,
                sx: pp.sx,
                sy: pp.sy,
                radius: 7.5 * pp.persp
            });
        }

        render() {
            const ctx = this.ctx;
            ctx.clearRect(0, 0, this.width, this.height);

            // Deep space physics backdrop gradient
            const bg = ctx.createRadialGradient(
                this.width * 0.5, this.height * 0.48, 30,
                this.width * 0.5, this.height * 0.5, Math.max(this.width, this.height) * 0.72
            );
            bg.addColorStop(0, "#0e243d");
            bg.addColorStop(1, "#050f1b");
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, this.width, this.height);

            this._drawBoundingBox();

            const items = [];
            if (this.options.showAxes) this._drawAxes(items);
            if (this.options.showSlicePlane) this._buildSlicePrimitives(items);
            if (this.options.showFieldLines) this._drawFieldLines(items);
            if (this.options.showVectors) this._drawVectorGrid(items);
            this._drawChargesAndProbe(items);

            // Painter's sort: draw farthest depth first
            items.sort((a, b) => b.depth - a.depth);

            for (let i = 0; i < items.length; i++) {
                const it = items[i];
                if (it.type === "quad") {
                    ctx.beginPath();
                    ctx.moveTo(it.pts[0].sx, it.pts[0].sy);
                    ctx.lineTo(it.pts[1].sx, it.pts[1].sy);
                    ctx.lineTo(it.pts[2].sx, it.pts[2].sy);
                    ctx.lineTo(it.pts[3].sx, it.pts[3].sy);
                    ctx.closePath();
                    ctx.fillStyle = it.fill;
                    ctx.fill();
                } else if (it.type === "line") {
                    ctx.beginPath();
                    ctx.moveTo(it.a.sx, it.a.sy);
                    ctx.lineTo(it.b.sx, it.b.sy);
                    ctx.strokeStyle = it.color;
                    ctx.lineWidth = it.width;
                    ctx.stroke();

                    if (it.arrow) {
                        const dx = it.b.sx - it.a.sx;
                        const dy = it.b.sy - it.a.sy;
                        const L = Math.hypot(dx, dy);
                        if (L > 3) {
                            const ux = dx / L;
                            const uy = dy / L;
                            const head = 5.5;
                            ctx.beginPath();
                            ctx.moveTo(it.b.sx, it.b.sy);
                            ctx.lineTo(it.b.sx - ux * head - uy * head * 0.55, it.b.sy - uy * head + ux * head * 0.55);
                            ctx.lineTo(it.b.sx - ux * head + uy * head * 0.55, it.b.sy - uy * head - ux * head * 0.55);
                            ctx.closePath();
                            ctx.fillStyle = it.color;
                            ctx.fill();
                        }
                    }

                    if (it.label) {
                        ctx.fillStyle = it.color;
                        ctx.font = "bold 12px Segoe UI, Arial, sans-serif";
                        ctx.fillText(it.label, it.b.sx + 5, it.b.sy - 4);
                    }
                } else if (it.type === "sphere") {
                    const r = Math.max(6, it.radius);
                    const grad = ctx.createRadialGradient(
                        it.sx - r * 0.32, it.sy - r * 0.32, r * 0.12,
                        it.sx, it.sy, r
                    );
                    if (it.q > 0) {
                        grad.addColorStop(0, "#ffb3b3");
                        grad.addColorStop(0.45, "#ff3b3b");
                        grad.addColorStop(1, "#8f0f0f");
                    } else {
                        grad.addColorStop(0, "#bae0ff");
                        grad.addColorStop(0.45, "#2b7eff");
                        grad.addColorStop(1, "#0d3580");
                    }

                    ctx.beginPath();
                    ctx.arc(it.sx, it.sy, r, 0, Math.PI * 2);
                    ctx.fillStyle = grad;
                    ctx.fill();

                    ctx.lineWidth = it.selected ? 2.8 : 1.3;
                    ctx.strokeStyle = it.selected ? "#fde047" : "rgba(255,255,255,0.85)";
                    ctx.stroke();

                    ctx.fillStyle = "#ffffff";
                    ctx.font = `bold ${Math.max(11, Math.round(r * 0.95))}px Segoe UI, Arial`;
                    ctx.textAlign = "center";
                    ctx.textBaseline = "middle";
                    ctx.fillText(it.q > 0 ? "+" : "−", it.sx, it.sy + 0.5);
                } else if (it.type === "probe") {
                    const r = Math.max(5.5, it.radius);
                    ctx.save();
                    ctx.strokeStyle = "#5eead4";
                    ctx.lineWidth = 1.8;
                    ctx.beginPath();
                    ctx.arc(it.sx, it.sy, r + 4, 0, Math.PI * 2);
                    ctx.stroke();

                    ctx.beginPath();
                    ctx.moveTo(it.sx - r - 8, it.sy);
                    ctx.lineTo(it.sx + r + 8, it.sy);
                    ctx.moveTo(it.sx, it.sy - r - 8);
                    ctx.lineTo(it.sx, it.sy + r + 8);
                    ctx.stroke();

                    ctx.beginPath();
                    ctx.arc(it.sx, it.sy, 3.6, 0, Math.PI * 2);
                    ctx.fillStyle = "#2ce69b";
                    ctx.fill();
                    ctx.restore();
                }
            }

            this._emitReadout();
        }

        _emitReadout() {
            const res = this.evaluateAt(this.probe.x, this.probe.y, this.probe.z, 0.0);
            this.onReadoutChange({
                probe: { ...this.probe },
                ...res,
                chargeCount: this.charges.length
            });
        }

        /* ---------------- STATE MUTATION API ---------------- */

        setCharges(list, selectIdx = 0) {
            this.charges = list.map((c) => ({ x: c.x, y: c.y, z: c.z, q: c.q }));
            this.selectedChargeIndex = this.charges.length > 0 ? Math.min(selectIdx, this.charges.length - 1) : -1;
            this._cacheDirty = true;
            this.render();
        }

        addCharge(q, x, y, z) {
            this.charges.push({ q, x, y, z });
            this.selectedChargeIndex = this.charges.length - 1;
            this._cacheDirty = true;
            this.render();
        }

        updateCharge(idx, patch) {
            if (idx < 0 || idx >= this.charges.length) return;
            Object.assign(this.charges[idx], patch);
            this._cacheDirty = true;
            this.render();
        }

        removeCharge(idx) {
            if (idx < 0 || idx >= this.charges.length) return;
            this.charges.splice(idx, 1);
            this.selectedChargeIndex = this.charges.length > 0 ? Math.min(idx, this.charges.length - 1) : -1;
            this._cacheDirty = true;
            this.render();
        }

        setProbe(x, y, z) {
            this.probe.x = x;
            this.probe.y = y;
            this.probe.z = z;
            this.render();
        }

        setOption(key, value) {
            this.options[key] = value;
            this.render();
        }

        resetCamera() {
            this.camera.yaw = 0.68;
            this.camera.pitch = 0.46;
            this.camera.zoom = 1.0;
            this.render();
        }

        zoomBy(factor) {
            this.camera.zoom = Math.max(0.55, Math.min(2.3, this.camera.zoom * factor));
            this.render();
        }

        /* ---------------- POINTER / TOUCH INTERACTION ---------------- */

        _resizeCanvas() {
            const rect = this.canvas.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const w = Math.max(320, Math.round(rect.width || 720));
            const h = Math.max(340, Math.round(rect.height || 520));
            this.width = w;
            this.height = h;
            this.canvas.width = Math.round(w * dpr);
            this.canvas.height = Math.round(h * dpr);
            this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            this.render();
        }

        _bindEvents() {
            this.canvas.addEventListener("pointerdown", (e) => {
                this._isDragging = true;
                this._dragMoved = false;
                this._lastPointer = { x: e.clientX, y: e.clientY };
                this.canvas.setPointerCapture(e.pointerId);
            });

            this.canvas.addEventListener("pointermove", (e) => {
                if (!this._isDragging) return;
                const dx = e.clientX - this._lastPointer.x;
                const dy = e.clientY - this._lastPointer.y;
                if (Math.hypot(dx, dy) > 2) {
                    this._dragMoved = true;
                }
                this.camera.yaw -= dx * 0.009;
                this.camera.pitch = Math.max(-1.35, Math.min(1.35, this.camera.pitch + dy * 0.009));
                this._lastPointer = { x: e.clientX, y: e.clientY };
                this.render();
            });

            this.canvas.addEventListener("pointerup", (e) => {
                if (this._isDragging && !this._dragMoved && this.options.showSlicePlane) {
                    const rect = this.canvas.getBoundingClientRect();
                    const mx = e.clientX - rect.left;
                    const my = e.clientY - rect.top;
                    const pt = this._screenToSlicePoint(mx, my);
                    if (pt) {
                        this.setProbe(pt.x, pt.y, pt.z);
                    }
                }
                this._isDragging = false;
            });

            this.canvas.addEventListener("wheel", (e) => {
                e.preventDefault();
                const factor = e.deltaY < 0 ? 1.09 : 0.92;
                this.zoomBy(factor);
            }, { passive: false });
        }
    }

    global.Electro3DSimulator = Electro3DSimulator;
})(window);
