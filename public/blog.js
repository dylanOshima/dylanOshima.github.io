/******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	var __webpack_modules__ = ({

/***/ "./src/styles.css":
/*!************************!*\
  !*** ./src/styles.css ***!
  \************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
// extracted by mini-css-extract-plugin


/***/ }),

/***/ "./src/js/blog.ts":
/*!************************!*\
  !*** ./src/js/blog.ts ***!
  \************************/
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
var background_1 = __webpack_require__(/*! ./components/background */ "./src/js/components/background.ts");
// Importing CSS so it gets added to html files
// TODO: Make this so it reads css from the actual html page
__webpack_require__(/*! ../styles.css */ "./src/styles.css");
/**
 * Adds dynamic information to the welcome blurb.
 */
function initializeWelcomeBlurb() {
    var greetings = ['Mabuhay', 'ようこそ', 'Bonjour', 'Welcome'];
    var age = (new Date()).getFullYear() - 1998;
    var location = 'Philippines';
    var ageEl = document.getElementById('curr-age');
    var locEl = document.getElementById('curr-loc');
    var welcomeEl = document.getElementById('welcome-msg');
    if (ageEl != null)
        ageEl.textContent = age.toString();
    if (locEl != null)
        locEl.textContent = location;
    if (welcomeEl != null) {
        var ind = Math.round((greetings.length - 1) * Math.random());
        var greeting = greetings[ind];
        if (greeting != null)
            welcomeEl.textContent = greeting;
    }
}
function main() {
    console.log('blogs!');
    initializeWelcomeBlurb();
    background_1.startHarmonograph();
}
window.addEventListener('DOMContentLoaded', main, { once: true });


/***/ }),

/***/ "./src/js/components/Harmonograph.ts":
/*!*******************************************!*\
  !*** ./src/js/components/Harmonograph.ts ***!
  \*******************************************/
/***/ ((__unused_webpack_module, exports) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.generatePendulumParams = void 0;
function generatePendulumParams(frequency, phase, amplitude, halflife) {
    return {
        frequency: frequency,
        phase: phase,
        amplitude: amplitude,
        halflife: halflife
    };
}
exports.generatePendulumParams = generatePendulumParams;
var Pendulum = /** @class */ (function () {
    function Pendulum(options, func) {
        if (func === void 0) { func = Math.sin; }
        var frequency = options.frequency, phase = options.phase, amplitude = options.amplitude, halflife = options.halflife;
        this.func = func;
        this.frequency = this.toRadians(frequency);
        this.phase = phase;
        this.amplitude = amplitude;
        this.damping = halflife;
    }
    Object.defineProperty(Pendulum.prototype, "setFrequency", {
        set: function (f) {
            this.frequency = f;
        },
        enumerable: false,
        configurable: true
    });
    Pendulum.prototype.toRadians = function (v) {
        return v * Math.PI / 180;
    };
    Pendulum.prototype.getValue = function (i, t) {
        var phase = this.toRadians(t * this.phase);
        return this.amplitude * Math.sin(i * this.frequency + phase) * Math.exp(-(this.damping * i));
    };
    return Pendulum;
}());
var Harmonograph = /** @class */ (function () {
    function Harmonograph(xParams, yParams) {
        var xPendulums = xParams.map(function (param) { return new Pendulum(param); });
        var yPendulums = yParams.map(function (param) { return new Pendulum(param, Math.cos); });
        this.getX = function (i, t) {
            var values = xPendulums.map(function (pend) { return pend.getValue(i, t); });
            return values.reduce(function (val, sum) { return val + sum; });
        };
        this.getY = function (i, t) {
            var values = yPendulums.map(function (pend) { return pend.getValue(i, t); });
            return values.reduce(function (val, sum) { return val + sum; });
        };
    }
    return Harmonograph;
}());
exports.default = Harmonograph;


/***/ }),

/***/ "./src/js/components/background.ts":
/*!*****************************************!*\
  !*** ./src/js/components/background.ts ***!
  \*****************************************/
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.startHarmonograph = void 0;
var Harmonograph_1 = __importDefault(__webpack_require__(/*! ./Harmonograph */ "./src/js/components/Harmonograph.ts"));
var Harmonograph_2 = __webpack_require__(/*! ./Harmonograph */ "./src/js/components/Harmonograph.ts");
var HarmonographView = /** @class */ (function () {
    function HarmonographView(canvas, context, xParams, yParams) {
        /**
         * Used to render the harmonograph on the canvas.
         */
        this.num_points = 10000;
        this.limit = 20;
        this.t = 1; // The timer for the current state of animation
        this.ctx = context;
        this.canvas = canvas;
        this.harmonograph = new Harmonograph_1.default(xParams, yParams);
    }
    // TODO: debounce
    HarmonographView.prototype.resize = function () {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.animate();
    };
    HarmonographView.prototype.draw = function (t) {
        var width = this.canvas.width;
        var height = this.canvas.height;
        var cx = width / 8;
        var cy = height / 8;
        var size = Math.min(width, height);
        var scale = 1.45 * size / (800 * Math.abs(Math.sin(0.0008 * t + 2)) + 400); // The function dictates the dilation
        // Drawing the points
        this.ctx.clearRect(0, 0, width, height);
        this.ctx.beginPath();
        for (var i = 0; i < this.num_points; i++) {
            var x = cx + scale * this.harmonograph.getX(i, t);
            var y = cy + scale * this.harmonograph.getY(i, t);
            if (i <= 1)
                this.ctx.moveTo(cx, cy);
            else
                this.ctx.lineTo(x, y);
        }
        // Coloring
        var gradient = this.ctx.createRadialGradient(cx, cy, this.limit, cx, cy, size / 2);
        gradient.addColorStop(0, '#833ab4');
        gradient.addColorStop(0.45, '#fd1d1d');
        gradient.addColorStop(1, '#fcb045');
        this.ctx.strokeStyle = gradient;
        this.ctx.globalAlpha = 0.3;
        this.ctx.stroke();
    };
    HarmonographView.prototype.animate = function () {
        var _this = this;
        if (this.timerRef != null)
            this.stopAnimating();
        this.t += 1;
        // Reset if we get too large
        if (this.t > this.num_points)
            this.stopAnimating();
        else {
            this.draw(this.t);
            this.timerRef = window.setTimeout(function () { return _this.animate(); }, 1);
        }
    };
    HarmonographView.prototype.stopAnimating = function () {
        if (this.timerRef != null) {
            window.clearTimeout(this.timerRef);
            this.timerRef == null;
        }
    };
    HarmonographView.prototype.save = function () {
        var link = document.createElement('a');
        link.download = 'background.png';
        link.href = this.canvas.toDataURL();
        link.click();
        link.remove();
    };
    return HarmonographView;
}());
function startHarmonograph() {
    // Fetch Canvas element
    var canvas = document.getElementById('background');
    if (canvas.getContext == null) {
        return;
    }
    // Get the context of the canvas
    var ctx = canvas.getContext('2d');
    if (ctx == null) {
        return;
    }
    // Initialize variables
    var xParams = [Harmonograph_2.generatePendulumParams(-3, 0.0101, 320, 0.0001), Harmonograph_2.generatePendulumParams(2, 0.0731, 150, 0.0001), Harmonograph_2.generatePendulumParams(4.01, 0.00134, 200, 0)];
    var yParams = [Harmonograph_2.generatePendulumParams(-3, 0.0101, 100, 0.0001), Harmonograph_2.generatePendulumParams(2.01, 0.0731, 100, 0.0001), Harmonograph_2.generatePendulumParams(4, 0.00134, 200, 0)];
    var harm = new HarmonographView(canvas, ctx, xParams, yParams);
    window.addEventListener('resize', function () { return harm.resize(); }, false);
    harm.resize();
    // Easter Egg!
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    window.getHarmonographView = function () { return harm; };
}
exports.startHarmonograph = startHarmonograph;


/***/ })

/******/ 	});
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		if(__webpack_module_cache__[moduleId]) {
/******/ 			return __webpack_module_cache__[moduleId].exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		var module = __webpack_module_cache__[moduleId] = {
/******/ 			// no module.id needed
/******/ 			// no module.loaded needed
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		__webpack_modules__[moduleId].call(module.exports, module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/make namespace object */
/******/ 	(() => {
/******/ 		// define __esModule on exports
/******/ 		__webpack_require__.r = (exports) => {
/******/ 			if(typeof Symbol !== 'undefined' && Symbol.toStringTag) {
/******/ 				Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
/******/ 			}
/******/ 			Object.defineProperty(exports, '__esModule', { value: true });
/******/ 		};
/******/ 	})();
/******/ 	
/************************************************************************/
/******/ 	// startup
/******/ 	// Load entry module
/******/ 	__webpack_require__("./src/js/blog.ts");
/******/ 	// This entry module used 'exports' so it can't be inlined
/******/ })()
;
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIndlYnBhY2s6Ly9wZXJzb25hbF9zaXRlLy4vc3JjL3N0eWxlcy5jc3M/MTU1MyIsIndlYnBhY2s6Ly9wZXJzb25hbF9zaXRlLy4vc3JjL2pzL2Jsb2cudHMiLCJ3ZWJwYWNrOi8vcGVyc29uYWxfc2l0ZS8uL3NyYy9qcy9jb21wb25lbnRzL0hhcm1vbm9ncmFwaC50cyIsIndlYnBhY2s6Ly9wZXJzb25hbF9zaXRlLy4vc3JjL2pzL2NvbXBvbmVudHMvYmFja2dyb3VuZC50cyIsIndlYnBhY2s6Ly9wZXJzb25hbF9zaXRlL3dlYnBhY2svYm9vdHN0cmFwIiwid2VicGFjazovL3BlcnNvbmFsX3NpdGUvd2VicGFjay9ydW50aW1lL21ha2UgbmFtZXNwYWNlIG9iamVjdCIsIndlYnBhY2s6Ly9wZXJzb25hbF9zaXRlL3dlYnBhY2svc3RhcnR1cCJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7OztBQUFBOzs7Ozs7Ozs7OztBQ0FhOztBQUNiLDJHQUE0RDtBQUM1RCwrQ0FBK0M7QUFDL0MsNERBQTREO0FBQzVELDZEQUF1QjtBQUV2Qjs7R0FFRztBQUNILFNBQVMsc0JBQXNCO0lBQzdCLElBQU0sU0FBUyxHQUFHLENBQUMsU0FBUyxFQUFFLE1BQU0sRUFBRSxTQUFTLEVBQUUsU0FBUyxDQUFDLENBQUM7SUFDNUQsSUFBTSxHQUFHLEdBQUcsQ0FBQyxJQUFJLElBQUksRUFBRSxDQUFDLENBQUMsV0FBVyxFQUFFLEdBQUcsSUFBSSxDQUFDO0lBQzlDLElBQU0sUUFBUSxHQUFHLGFBQWEsQ0FBQztJQUUvQixJQUFNLEtBQUssR0FBRyxRQUFRLENBQUMsY0FBYyxDQUFDLFVBQVUsQ0FBQyxDQUFDO0lBQ2xELElBQU0sS0FBSyxHQUFHLFFBQVEsQ0FBQyxjQUFjLENBQUMsVUFBVSxDQUFDLENBQUM7SUFDbEQsSUFBTSxTQUFTLEdBQUcsUUFBUSxDQUFDLGNBQWMsQ0FBQyxhQUFhLENBQUMsQ0FBQztJQUV6RCxJQUFJLEtBQUssSUFBSSxJQUFJO1FBQUcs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O1dBQ0E7V0FDQSxzREFBc0Qsa0JBQWtCO1dBQ3hFO1dBQ0EsK0NBQStDLGNBQWM7V0FDN0QsRTs7OztVQ05BO1VBQ0E7VUFDQTtVQUNBIiwiZmlsZSI6ImJsb2cuanMiLCJzb3VyY2VzQ29udGVudCI6WyIvLyBleHRyYWN0ZWQgYnkgbWluaS1jc3MtZXh0cmFjdC1wbHVnaW5cbmV4cG9ydCB7fTsiLCIndXNlIHN0cmljdCc7XG5pbXBvcnQgeyBzdGFydEhhcm1vbm9ncmFwaCB9IGZyb20gJy4vY29tcG9uZW50cy9iYWNrZ3JvdW5kJztcbi8vIEltcG9ydGluZyBDU1Mgc28gaXQgZ2V0cyBhZGRlZCB0byBodG1sIGZpbGVzXG4vLyBUT0RPOiBNYWtlIHRoaXMgc28gaXQgcmVhZHMgY3NzIGZyb20gdGhlIGFjdHVhbCBodG1sIHBhZ2VcbmltcG9ydCAnLi4vc3R5bGVzLmNzcyc7XG5cbi8qKlxuICogQWRkcyBkeW5hbWljIGluZm9ybWF0aW9uIHRvIHRoZSB3ZWxjb21lIGJsdXJiLlxuICovXG5mdW5jdGlvbiBpbml0aWFsaXplV2VsY29tZUJsdXJiKCkge1xuICBjb25zdCBncmVldGluZ3MgPSBbJ01hYnVoYXknLCAn44KI44GG44GT44GdJywgJ0JvbmpvdXInLCAnV2VsY29tZSddO1xuICBjb25zdCBhZ2UgPSAobmV3IERhdGUoKSkuZ2V0RnVsbFllYXIoKSAtIDE5OTg7XG4gIGNvbnN0IGxvY2F0aW9uID0gJ1BoaWxpcHBpbmVzJztcblxuICBjb25zdCBhZ2VFbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjdXJyLWFnZScpO1xuICBjb25zdCBsb2NFbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjdXJyLWxvYycpO1xuICBjb25zdCB3ZWxjb21lRWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnd2VsY29tZS1tc2cnKTtcblxuICBpZiAoYWdlRWwgIT0gbnVsbCApIGFnZUVsLnRleHRDb250ZW50ID0gYWdlLnRvU3RyaW5nKCk7XG4gIGlmIChsb2NFbCAhPSBudWxsICkgbG9jRWwudGV4dENvbnRlbnQgPSBsb2NhdGlvbjtcbiAgaWYgKHdlbGNvbWVFbCAhPSBudWxsICkge1xuICAgIGNvbnN0IGluZCA9IE1hdGgucm91bmQoKGdyZWV0aW5ncy5sZW5ndGggLSAxKSAqIE1hdGgucmFuZG9tKCkpO1xuICAgIGNvbnN0IGdyZWV0aW5nID0gZ3JlZXRpbmdzW2luZF07XG4gICAgaWYgKGdyZWV0aW5nICE9IG51bGwpIHdlbGNvbWVFbC50ZXh0Q29udGVudCA9IGdyZWV0aW5nO1xuICB9ICBcbn1cblxuZnVuY3Rpb24gbWFpbigpIHtcbiAgY29uc29sZS5sb2coJ2Jsb2dzIScpO1xuICBpbml0aWFsaXplV2VsY29tZUJsdXJiKCk7XG4gIHN0YXJ0SGFybW9ub2dyYXBoKCk7XG59XG5cbndpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdET01Db250ZW50TG9hZGVkJywgbWFpbiwge29uY2U6IHRydWV9KTsiLCIndXNlIHN0cmljdCc7XG5cbmV4cG9ydCB0eXBlIFBlbmR1bHVtUGFyYW1zID0ge1xuICBmcmVxdWVuY3k6IG51bWJlcixcbiAgcGhhc2U6IG51bWJlcixcbiAgYW1wbGl0dWRlOiBudW1iZXIsXG4gIGhhbGZsaWZlOiBudW1iZXJcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdlbmVyYXRlUGVuZHVsdW1QYXJhbXMoZnJlcXVlbmN5Om51bWJlciwgcGhhc2U6bnVtYmVyLCBhbXBsaXR1ZGU6bnVtYmVyLCBoYWxmbGlmZTpudW1iZXIpOiBQZW5kdWx1bVBhcmFtcyB7XG4gIHJldHVybiB7XG4gICAgZnJlcXVlbmN5LFxuICAgIHBoYXNlLFxuICAgIGFtcGxpdHVkZSxcbiAgICBoYWxmbGlmZSBcbiAgfSBcbn1cblxuY2xhc3MgUGVuZHVsdW0ge1xuICBmdW5jOiAoeDogbnVtYmVyKSA9PiBudW1iZXI7XG4gIGZyZXF1ZW5jeTogbnVtYmVyO1xuICBwaGFzZTogbnVtYmVyO1xuICBhbXBsaXR1ZGU6IG51bWJlcjtcbiAgZGFtcGluZzogbnVtYmVyO1xuXG4gIGNvbnN0cnVjdG9yKG9wdGlvbnM6IFBlbmR1bHVtUGFyYW1zLCBmdW5jID0gTWF0aC5zaW4pIHtcbiAgICBjb25zdCB7IGZyZXF1ZW5jeSwgcGhhc2UsIGFtcGxpdHVkZSwgaGFsZmxpZmUgfSA9IG9wdGlvbnM7XG4gICAgdGhpcy5mdW5jID0gZnVuYztcbiAgICB0aGlzLmZyZXF1ZW5jeSA9IHRoaXMudG9SYWRpYW5zKGZyZXF1ZW5jeSk7XG4gICAgdGhpcy5waGFzZSA9IHBoYXNlO1xuICAgIHRoaXMuYW1wbGl0dWRlID0gYW1wbGl0dWRlO1xuICAgIHRoaXMuZGFtcGluZyA9IGhhbGZsaWZlO1xuICB9XG5cbiAgc2V0IHNldEZyZXF1ZW5jeShmOiBudW1iZXIpIHtcbiAgICB0aGlzLmZyZXF1ZW5jeSA9IGY7XG4gIH1cblxuICB0b1JhZGlhbnModjogbnVtYmVyKSB7XG4gICAgcmV0dXJuIHYgKiBNYXRoLlBJIC8gMTgwO1xuICB9XG5cbiAgZ2V0VmFsdWUoaTpudW1iZXIsIHQ6bnVtYmVyKTogbnVtYmVyIHtcbiAgICBjb25zdCBwaGFzZSA9IHRoaXMudG9SYWRpYW5zKHQgKiB0aGlzLnBoYXNlKTtcbiAgICByZXR1cm4gdGhpcy5hbXBsaXR1ZGUgKiBNYXRoLnNpbihpICogdGhpcy5mcmVxdWVuY3kgKyBwaGFzZSkqTWF0aC5leHAoLSh0aGlzLmRhbXBpbmcqaSkpO1xuICB9XG59XG5cbmNsYXNzIEhhcm1vbm9ncmFwaCB7XG4gIC8qKlxuICAgKiBBIGhhcm1vbm9ncmFwaCBjcmVhdGVzIGl0cyBmaWd1cmVzIHVzaW5nIHRoZSBtb3ZlbWVudHMgb2YgZGFtcGVkIHBlbmR1bHVtcy4gVGhlIG1vdmVtZW50IG9mIGEgZGFtcGVkIHBlbmR1bHVtIGlzIGRlc2NyaWJlZCBieSB0aGUgZXF1YXRpb25cbiAgICogeCh0KT1BKnNpbih0ZitwKWVeey1kdH1cbiAgICogaW4gd2hpY2g6XG4gICAqICAgZiByZXByZXNlbnRzIGZyZXF1ZW5jeSxcbiAgICogICBwIHJlcHJlc2VudHMgcGhhc2UsXG4gICAqICAgQSByZXByZXNlbnRzIGFtcGxpdHVkZSxcbiAgICogICBkIHJlcHJlc2VudHMgZGFtcGluZ1xuICAgKiAgIHQgcmVwcmVzZW50cyB0aW1lLlxuICAgKi9cblxuICBnZXRYOiAoaTogbnVtYmVyLCB0OiBudW1iZXIpID0+IG51bWJlcjtcbiAgZ2V0WTogKGk6IG51bWJlciwgdDpudW1iZXIpID0+IG51bWJlcjtcblxuICBjb25zdHJ1Y3RvcihcbiAgICB4UGFyYW1zOiBQZW5kdWx1bVBhcmFtc1tdLCBcbiAgICB5UGFyYW1zOiBQZW5kdWx1bVBhcmFtc1tdLCBcbiAgICAvLyByb3RhdGluZzogUGVuZHVsdW1QYXJhbXM/XG4gICkge1xuICAgIGNvbnN0IHhQZW5kdWx1bXMgPSB4UGFyYW1zLm1hcChwYXJhbSA9PiBuZXcgUGVuZHVsdW0ocGFyYW0pKTtcbiAgICBjb25zdCB5UGVuZHVsdW1zID0geVBhcmFtcy5tYXAocGFyYW0gPT4gbmV3IFBlbmR1bHVtKHBhcmFtLCBNYXRoLmNvcykpO1xuXG4gICAgdGhpcy5nZXRYID0gZnVuY3Rpb24oaSwgdCkge1xuICAgICAgY29uc3QgdmFsdWVzID0geFBlbmR1bHVtcy5tYXAocGVuZCA9PiBwZW5kLmdldFZhbHVlKGksIHQpKTtcbiAgICAgIHJldHVybiB2YWx1ZXMucmVkdWNlKCh2YWwsIHN1bSkgPT4gdmFsICsgc3VtKTtcbiAgICB9XG5cbiAgICB0aGlzLmdldFkgPSBmdW5jdGlvbihpLCB0KSB7XG4gICAgICBjb25zdCB2YWx1ZXMgPSB5UGVuZHVsdW1zLm1hcChwZW5kID0+IHBlbmQuZ2V0VmFsdWUoaSwgdCkpO1xuICAgICAgcmV0dXJuIHZhbHVlcy5yZWR1Y2UoKHZhbCwgc3VtKSA9PiB2YWwgKyBzdW0pO1xuICAgIH1cbiAgfVxufVxuXG5leHBvcnQgZGVmYXVsdCBIYXJtb25vZ3JhcGg7IiwiJ3VzZSBzdHJpY3QnO1xuaW1wb3J0IEhhcm1vbm9ncmFwaCBmcm9tICcuL0hhcm1vbm9ncmFwaCc7XG5pbXBvcnQgeyBnZW5lcmF0ZVBlbmR1bHVtUGFyYW1zLCBQZW5kdWx1bVBhcmFtcyB9IGZyb20gJy4vSGFybW9ub2dyYXBoJztcblxuY2xhc3MgSGFybW9ub2dyYXBoVmlldyB7XG4gIC8qKlxuICAgKiBVc2VkIHRvIHJlbmRlciB0aGUgaGFybW9ub2dyYXBoIG9uIHRoZSBjYW52YXMuIFxuICAgKi9cbiAgbnVtX3BvaW50cyA9IDEwMDAwXG4gIGxpbWl0ID0gMjA7XG4gIHQgPSAxOyAgLy8gVGhlIHRpbWVyIGZvciB0aGUgY3VycmVudCBzdGF0ZSBvZiBhbmltYXRpb25cbiAgaGFybW9ub2dyYXBoOiBIYXJtb25vZ3JhcGg7XG4gIGN0eDogQ2FudmFzUmVuZGVyaW5nQ29udGV4dDJEO1xuICBjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50O1xuICB0aW1lclJlZj86IG51bWJlcjtcblxuICBjb25zdHJ1Y3RvcihcbiAgICBjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50LCBcbiAgICBjb250ZXh0OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQsXG4gICAgeFBhcmFtczogUGVuZHVsdW1QYXJhbXNbXSxcbiAgICB5UGFyYW1zOiBQZW5kdWx1bVBhcmFtc1tdXG4gICkge1xuICAgIHRoaXMuY3R4ID0gY29udGV4dDtcbiAgICB0aGlzLmNhbnZhcyA9IGNhbnZhcztcbiAgICB0aGlzLmhhcm1vbm9ncmFwaCA9IG5ldyBIYXJtb25vZ3JhcGgoeFBhcmFtcywgeVBhcmFtcyk7XG4gIH1cblxuICAvLyBUT0RPOiBkZWJvdW5jZVxuICByZXNpemUoKSB7XG4gICAgdGhpcy5jYW52YXMud2lkdGggPSB3aW5kb3cuaW5uZXJXaWR0aDtcbiAgICB0aGlzLmNhbnZhcy5oZWlnaHQgPSB3aW5kb3cuaW5uZXJIZWlnaHQ7XG4gICAgdGhpcy5hbmltYXRlKCk7XG4gIH1cblxuICBkcmF3KHQ6bnVtYmVyKSB7XG4gICAgY29uc3Qgd2lkdGggPSB0aGlzLmNhbnZhcy53aWR0aDtcbiAgICBjb25zdCBoZWlnaHQgPSB0aGlzLmNhbnZhcy5oZWlnaHQ7XG4gICAgY29uc3QgY3ggPSB3aWR0aC84O1xuICAgIGNvbnN0IGN5ID0gaGVpZ2h0Lzg7XG4gICAgY29uc3Qgc2l6ZSA9IE1hdGgubWluKHdpZHRoLCBoZWlnaHQpO1xuICAgIGNvbnN0IHNjYWxlID0gMS40NSpzaXplIC8gKDgwMCpNYXRoLmFicyhNYXRoLnNpbigwLjAwMDgqdCArIDIpKSArIDQwMCk7IC8vIFRoZSBmdW5jdGlvbiBkaWN0YXRlcyB0aGUgZGlsYXRpb25cbiAgICBcbiAgICAvLyBEcmF3aW5nIHRoZSBwb2ludHNcbiAgICB0aGlzLmN0eC5jbGVhclJlY3QoMCwgMCwgd2lkdGgsIGhlaWdodCk7XG4gICAgdGhpcy5jdHguYmVnaW5QYXRoKCk7XG4gICAgZm9yKGxldCBpPTA7IGk8dGhpcy5udW1fcG9pbnRzOyBpKyspIHtcbiAgICAgIGNvbnN0IHggPSBjeCArIHNjYWxlICogdGhpcy5oYXJtb25vZ3JhcGguZ2V0WChpLCB0KTtcbiAgICAgIGNvbnN0IHkgPSBjeSArIHNjYWxlICogdGhpcy5oYXJtb25vZ3JhcGguZ2V0WShpLCB0KTtcbiAgICAgIGlmKGkgPD0gMSkgdGhpcy5jdHgubW92ZVRvKGN4LCBjeSlcbiAgICAgIGVsc2UgdGhpcy5jdHgubGluZVRvKHgsIHkpO1xuICAgIH1cblxuICAgIC8vIENvbG9yaW5nXG4gICAgY29uc3QgZ3JhZGllbnQgPSB0aGlzLmN0eC5jcmVhdGVSYWRpYWxHcmFkaWVudChjeCwgY3ksIHRoaXMubGltaXQsIGN4LCBjeSwgc2l6ZS8yKTtcbiAgICBncmFkaWVudC5hZGRDb2xvclN0b3AoMCwgJyM4MzNhYjQnKTtcbiAgICBncmFkaWVudC5hZGRDb2xvclN0b3AoMC40NSwgJyNmZDFkMWQnKTtcbiAgICBncmFkaWVudC5hZGRDb2xvclN0b3AoMSwgJyNmY2IwNDUnKTtcbiAgICB0aGlzLmN0eC5zdHJva2VTdHlsZSA9IGdyYWRpZW50O1xuICAgIHRoaXMuY3R4Lmdsb2JhbEFscGhhID0gMC4zXG4gICAgdGhpcy5jdHguc3Ryb2tlKCk7XG4gIH1cblxuICBhbmltYXRlKCkge1xuICAgIGlmKHRoaXMudGltZXJSZWYgIT0gbnVsbCkgdGhpcy5zdG9wQW5pbWF0aW5nKCk7XG5cbiAgICB0aGlzLnQgKz0gMTtcbiAgICAvLyBSZXNldCBpZiB3ZSBnZXQgdG9vIGxhcmdlXG4gICAgaWYodGhpcy50ID4gdGhpcy5udW1fcG9pbnRzKSB0aGlzLnN0b3BBbmltYXRpbmcoKTtcbiAgICBlbHNlIHtcbiAgICAgIHRoaXMuZHJhdyh0aGlzLnQpO1xuICAgICAgdGhpcy50aW1lclJlZiA9IHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IHRoaXMuYW5pbWF0ZSgpLCAxKTtcbiAgICB9XG4gIH1cblxuICBzdG9wQW5pbWF0aW5nKCkge1xuICAgIGlmKHRoaXMudGltZXJSZWYgIT0gbnVsbCkge1xuICAgICAgd2luZG93LmNsZWFyVGltZW91dCh0aGlzLnRpbWVyUmVmKTtcbiAgICAgIHRoaXMudGltZXJSZWYgPT0gbnVsbDtcbiAgICB9XG4gIH1cblxuICBzYXZlKCkge1xuICAgIGNvbnN0IGxpbmsgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdhJyk7XG4gICAgbGluay5kb3dubG9hZCA9ICdiYWNrZ3JvdW5kLnBuZyc7XG4gICAgbGluay5ocmVmID0gdGhpcy5jYW52YXMudG9EYXRhVVJMKClcbiAgICBsaW5rLmNsaWNrKCk7XG4gICAgbGluay5yZW1vdmUoKTtcbiAgfVxufVxuXG5leHBvcnQgZnVuY3Rpb24gc3RhcnRIYXJtb25vZ3JhcGgoKTp2b2lkIHtcbiAgLy8gRmV0Y2ggQ2FudmFzIGVsZW1lbnRcbiAgY29uc3QgY2FudmFzID0gPEhUTUxDYW52YXNFbGVtZW50PiBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYmFja2dyb3VuZCcpO1xuXG4gIGlmKGNhbnZhcy5nZXRDb250ZXh0ID09IG51bGwpIHtcbiAgICByZXR1cm47XG4gIH1cbiAgLy8gR2V0IHRoZSBjb250ZXh0IG9mIHRoZSBjYW52YXNcbiAgY29uc3QgY3R4ID0gY2FudmFzLmdldENvbnRleHQoJzJkJyk7XG4gIGlmKGN0eCA9PSBudWxsKSB7XG4gICAgcmV0dXJuO1xuICB9XG5cbiAgLy8gSW5pdGlhbGl6ZSB2YXJpYWJsZXNcbiAgY29uc3QgeFBhcmFtcyA9IFtnZW5lcmF0ZVBlbmR1bHVtUGFyYW1zKC0zLDAuMDEwMSwzMjAsMC4wMDAxKSwgZ2VuZXJhdGVQZW5kdWx1bVBhcmFtcygyLDAuMDczMSwxNTAsMC4wMDAxKSwgZ2VuZXJhdGVQZW5kdWx1bVBhcmFtcyg0LjAxLDAuMDAxMzQsMjAwLDApXTtcbiAgY29uc3QgeVBhcmFtcyA9IFtnZW5lcmF0ZVBlbmR1bHVtUGFyYW1zKC0zLDAuMDEwMSwxMDAsMC4wMDAxKSwgZ2VuZXJhdGVQZW5kdWx1bVBhcmFtcygyLjAxLDAuMDczMSwxMDAsMC4wMDAxKSwgZ2VuZXJhdGVQZW5kdWx1bVBhcmFtcyg0LDAuMDAxMzQsMjAwLDApXTtcbiAgY29uc3QgaGFybSA9IG5ldyBIYXJtb25vZ3JhcGhWaWV3KGNhbnZhcywgY3R4LCB4UGFyYW1zLCB5UGFyYW1zKTtcblxuICB3aW5kb3cuYWRkRXZlbnRMaXN0ZW5lcigncmVzaXplJywgKCkgPT4gaGFybS5yZXNpemUoKSwgZmFsc2UpO1xuICBoYXJtLnJlc2l6ZSgpO1xuXG4gIC8vIEVhc3RlciBFZ2chXG4gIC8vIGVzbGludC1kaXNhYmxlLW5leHQtbGluZSBAdHlwZXNjcmlwdC1lc2xpbnQvbm8tZXhwbGljaXQtYW55XG4gICh3aW5kb3cgYXMgYW55KS5nZXRIYXJtb25vZ3JhcGhWaWV3ID0gKCkgPT4gaGFybTtcbn1cbiIsIi8vIFRoZSBtb2R1bGUgY2FjaGVcbnZhciBfX3dlYnBhY2tfbW9kdWxlX2NhY2hlX18gPSB7fTtcblxuLy8gVGhlIHJlcXVpcmUgZnVuY3Rpb25cbmZ1bmN0aW9uIF9fd2VicGFja19yZXF1aXJlX18obW9kdWxlSWQpIHtcblx0Ly8gQ2hlY2sgaWYgbW9kdWxlIGlzIGluIGNhY2hlXG5cdGlmKF9fd2VicGFja19tb2R1bGVfY2FjaGVfX1ttb2R1bGVJZF0pIHtcblx0XHRyZXR1cm4gX193ZWJwYWNrX21vZHVsZV9jYWNoZV9fW21vZHVsZUlkXS5leHBvcnRzO1xuXHR9XG5cdC8vIENyZWF0ZSBhIG5ldyBtb2R1bGUgKGFuZCBwdXQgaXQgaW50byB0aGUgY2FjaGUpXG5cdHZhciBtb2R1bGUgPSBfX3dlYnBhY2tfbW9kdWxlX2NhY2hlX19bbW9kdWxlSWRdID0ge1xuXHRcdC8vIG5vIG1vZHVsZS5pZCBuZWVkZWRcblx0XHQvLyBubyBtb2R1bGUubG9hZGVkIG5lZWRlZFxuXHRcdGV4cG9ydHM6IHt9XG5cdH07XG5cblx0Ly8gRXhlY3V0ZSB0aGUgbW9kdWxlIGZ1bmN0aW9uXG5cdF9fd2VicGFja19tb2R1bGVzX19bbW9kdWxlSWRdLmNhbGwobW9kdWxlLmV4cG9ydHMsIG1vZHVsZSwgbW9kdWxlLmV4cG9ydHMsIF9fd2VicGFja19yZXF1aXJlX18pO1xuXG5cdC8vIFJldHVybiB0aGUgZXhwb3J0cyBvZiB0aGUgbW9kdWxlXG5cdHJldHVybiBtb2R1bGUuZXhwb3J0cztcbn1cblxuIiwiLy8gZGVmaW5lIF9fZXNNb2R1bGUgb24gZXhwb3J0c1xuX193ZWJwYWNrX3JlcXVpcmVfXy5yID0gKGV4cG9ydHMpID0+IHtcblx0aWYodHlwZW9mIFN5bWJvbCAhPT0gJ3VuZGVmaW5lZCcgJiYgU3ltYm9sLnRvU3RyaW5nVGFnKSB7XG5cdFx0T2JqZWN0LmRlZmluZVByb3BlcnR5KGV4cG9ydHMsIFN5bWJvbC50b1N0cmluZ1RhZywgeyB2YWx1ZTogJ01vZHVsZScgfSk7XG5cdH1cblx0T2JqZWN0LmRlZmluZVByb3BlcnR5KGV4cG9ydHMsICdfX2VzTW9kdWxlJywgeyB2YWx1ZTogdHJ1ZSB9KTtcbn07IiwiLy8gc3RhcnR1cFxuLy8gTG9hZCBlbnRyeSBtb2R1bGVcbl9fd2VicGFja19yZXF1aXJlX18oXCIuL3NyYy9qcy9ibG9nLnRzXCIpO1xuLy8gVGhpcyBlbnRyeSBtb2R1bGUgdXNlZCAnZXhwb3J0cycgc28gaXQgY2FuJ3QgYmUgaW5saW5lZFxuIl0sInNvdXJjZVJvb3QiOiIifQ==