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

/***/ "./src/js/components/Harmonograph.ts":
/*!*******************************************!*\
  !*** ./src/js/components/Harmonograph.ts ***!
  \*******************************************/
/***/ ((__unused_webpack_module, exports) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.generatePendulumParams = generatePendulumParams;
function generatePendulumParams(frequency, phase, amplitude, halflife) {
    return {
        frequency: frequency,
        phase: phase,
        amplitude: amplitude,
        halflife: halflife
    };
}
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
exports["default"] = Harmonograph;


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
exports.startHarmonograph = startHarmonograph;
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
        this.timerRef = null;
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
            this.timerRef = null;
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
    var xParams = [(0, Harmonograph_2.generatePendulumParams)(-3, 0.0101, 320, 0.0001), (0, Harmonograph_2.generatePendulumParams)(2, 0.0731, 150, 0.0001), (0, Harmonograph_2.generatePendulumParams)(4.01, 0.00134, 200, 0)];
    var yParams = [(0, Harmonograph_2.generatePendulumParams)(-3, 0.0101, 100, 0.0001), (0, Harmonograph_2.generatePendulumParams)(2.01, 0.0731, 100, 0.0001), (0, Harmonograph_2.generatePendulumParams)(4, 0.00134, 200, 0)];
    var harm = new HarmonographView(canvas, ctx, xParams, yParams);
    window.addEventListener('resize', function () { return harm.resize(); }, false);
    harm.resize();
    // Easter Egg!
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    window.getHarmonographView = function () { return harm; };
}


/***/ })

/******/ 	});
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		var cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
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
var __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it needs to be isolated against other modules in the chunk.
(() => {
var exports = __webpack_exports__;
/*!************************!*\
  !*** ./src/js/blog.ts ***!
  \************************/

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
    (0, background_1.startHarmonograph)();
}
window.addEventListener('DOMContentLoaded', main, { once: true });

})();

/******/ })()
;
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYmxvZy5qcyIsIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7OztBQUFBOzs7Ozs7Ozs7OztBQ0FhOztBQVNiLHdEQU9DO0FBUEQsU0FBZ0Isc0JBQXNCLENBQUMsU0FBZ0IsRUFBRSxLQUFZLEVBQUUsU0FBZ0IsRUFBRSxRQUFlO0lBQ3RHLE9BQU87UUFDTCxTQUFTO1FBQ1QsS0FBSztRQUNMLFNBQVM7UUFDVCxRQUFRO0tBQ1Q7QUFDSCxDQUFDO0FBRUQ7SUFPRSxrQkFBWSxPQUF1QixFQUFFLElBQWU7UUFBZiw4QkFBTyxJQUFJLENBQUMsR0FBRztRQUMxQyxhQUFTLEdBQWlDLE9BQU8sVUFBeEMsRUFBRSxLQUFLLEdBQTBCLE9BQU8sTUFBakMsRUFBRSxTQUFTLEdBQWUsT0FBTyxVQUF0QixFQUFFLFFBQVEsR0FBSyxPQUFPLFNBQVosQ0FBYTtRQUMxRCxJQUFJLENBQUMsSUFBSSxHQUFHLElBQUksQ0FBQztRQUNqQixJQUFJLENBQUMsU0FBUyxHQUFHLElBQUksQ0FBQyxTQUFTLENBQUMsU0FBUyxDQUFDLENBQUM7UUFDM0MsSUFBSSxDQUFDLEtBQUssR0FBRyxLQUFLLENBQUM7UUFDbkIsSUFBSSxDQUFDLFNBQVMsR0FBRyxTQUFTLENBQUM7UUFDM0IsSUFBSSxDQUFDLE9BQU8sR0FBRyxRQUFRLENBQUM7SUFDMUIsQ0FBQztJQUVELHNCQUFJLGtDQUFZO2FBQWhCLFVBQWlCLENBQVM7WUFDeEIsSUFBSSxDQUFDLFNBQVMsR0FBRyxDQUFDLENBQUM7UUFDckIsQ0FBQzs7O09BQUE7SUFFRCw0QkFBUyxHQUFULFVBQVUsQ0FBUztRQUNqQixPQUFPLENBQUMsR0FBRyxJQUFJLENBQUMsRUFBRSxHQUFHLEdBQUcsQ0FBQztJQUMzQixDQUFDO0lBRUQsMkJBQVEsR0FBUixVQUFTLENBQVEsRUFBRSxDQUFRO1FBQ3pCLElBQU0sS0FBSyxHQUFHLElBQUksQ0FBQyxTQUFTLENBQUMsQ0FBQyxHQUFHLElBQUksQ0FBQyxLQUFLLENBQUMsQ0FBQztRQUM3QyxPQUFPLElBQUksQ0FBQyxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsQ0FBQyxDQUFDLEdBQUcsSUFBSSxDQUFDLFNBQVMsR0FBRyxLQUFLLENBQUMsR0FBQyxJQUFJLENBQUMsR0FBRyxDQUFDLENBQUMsQ0FBQyxJQUFJLENBQUMsT0FBTyxHQUFDLENBQUMsQ0FBQyxDQUFDLENBQUM7SUFDM0YsQ0FBQztJQUNILGVBQUM7QUFBRCxDQUFDO0FBRUQ7SUFlRSxzQkFDRSxPQUF5QixFQUN6QixPQUF5QjtRQUd6QixJQUFNLFVBQVUsR0FBRyxPQUFPLENBQUMsR0FBRyxDQUFDLGVBQUssSUFBSSxXQUFJLFFBQVEsQ0FBQyxLQUFLLENBQUMsRUFBbkIsQ0FBbUIsQ0FBQyxDQUFDO1FBQzdELElBQU0sVUFBVSxHQUFHLE9BQU8sQ0FBQyxHQUFHLENBQUMsZUFBSyxJQUFJLFdBQUksUUFBUSxDQUFDLEtBQUssRUFBRSxJQUFJLENBQUMsR0FBRyxDQUFDLEVBQTdCLENBQTZCLENBQUMsQ0FBQztRQUV2RSxJQUFJLENBQUMsSUFBSSxHQUFHLFVBQVMsQ0FBQyxFQUFFLENBQUM7WUFDdkIsSUFBTSxNQUFNLEdBQUcsVUFBVSxDQUFDLEdBQUcsQ0FBQyxjQUFJLElBQUksV0FBSSxDQUFDLFFBQVEsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLEVBQW5CLENBQW1CLENBQUMsQ0FBQztZQUMzRCxPQUFPLE1BQU0sQ0FBQyxNQUFNLENBQUMsVUFBQyxHQUFHLEVBQUUsR0FBRyxJQUFLLFVBQUcsR0FBRyxHQUFHLEVBQVQsQ0FBUyxDQUFDLENBQUM7UUFDaEQsQ0FBQztRQUVELElBQUksQ0FBQyxJQUFJLEdBQUcsVUFBUyxDQUFDLEVBQUUsQ0FBQztZQUN2QixJQUFNLE1BQU0sR0FBRyxVQUFVLENBQUMsR0FBRyxDQUFDLGNBQUksSUFBSSxXQUFJLENBQUMsUUFBUSxDQUFDLENBQUMsRUFBRSxDQUFDLENBQUMsRUFBbkIsQ0FBbUIsQ0FBQyxDQUFDO1lBQzNELE9BQU8sTUFBTSxDQUFDLE1BQU0sQ0FBQyxVQUFDLEdBQUcsRUFBRSxHQUFHLElBQUssVUFBRyxHQUFHLEdBQUcsRUFBVCxDQUFTLENBQUMsQ0FBQztRQUNoRCxDQUFDO0lBQ0gsQ0FBQztJQUNILG1CQUFDO0FBQUQsQ0FBQztBQUVELHFCQUFlLFlBQVksQ0FBQzs7Ozs7Ozs7Ozs7QUNuRmY7Ozs7O0FBMEZiLDhDQXdCQztBQWpIRCx1SEFBMEM7QUFDMUMsc0dBQXdFO0FBRXhFO0lBWUUsMEJBQ0UsTUFBeUIsRUFDekIsT0FBaUMsRUFDakMsT0FBeUIsRUFDekIsT0FBeUI7UUFmM0I7O1dBRUc7UUFDSCxlQUFVLEdBQUcsS0FBSztRQUNsQixVQUFLLEdBQUcsRUFBRSxDQUFDO1FBQ1gsTUFBQyxHQUFHLENBQUMsQ0FBQyxDQUFFLCtDQUErQztRQUl2RCxhQUFRLEdBQWtCLElBQUksQ0FBQztRQVE3QixJQUFJLENBQUMsR0FBRyxHQUFHLE9BQU8sQ0FBQztRQUNuQixJQUFJLENBQUMsTUFBTSxHQUFHLE1BQU0sQ0FBQztRQUNyQixJQUFJLENBQUMsWUFBWSxHQUFHLElBQUksc0JBQVksQ0FBQyxPQUFPLEVBQUUsT0FBTyxDQUFDLENBQUM7SUFDekQsQ0FBQztJQUVELGlCQUFpQjtJQUNqQixpQ0FBTSxHQUFOO1FBQ0UsSUFBSSxDQUFDLE1BQU0sQ0FBQyxLQUFLLEdBQUcsTUFBTSxDQUFDLFVBQVUsQ0FBQztRQUN0QyxJQUFJLENBQUMsTUFBTSxDQUFDLE1BQU0sR0FBRyxNQUFNLENBQUMsV0FBVyxDQUFDO1FBQ3hDLElBQUksQ0FBQyxPQUFPLEVBQUUsQ0FBQztJQUNqQixDQUFDO0lBRUQsK0JBQUksR0FBSixVQUFLLENBQVE7UUFDWCxJQUFNLEtBQUssR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQztRQUNoQyxJQUFNLE1BQU0sR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDLE1BQU0sQ0FBQztRQUNsQyxJQUFNLEVBQUUsR0FBRyxLQUFLLEdBQUMsQ0FBQyxDQUFDO1FBQ25CLElBQU0sRUFBRSxHQUFHLE1BQU0sR0FBQyxDQUFDLENBQUM7UUFDcEIsSUFBTSxJQUFJLEdBQUcsSUFBSSxDQUFDLEdBQUcsQ0FBQyxLQUFLLEVBQUUsTUFBTSxDQUFDLENBQUM7UUFDckMsSUFBTSxLQUFLLEdBQUcsSUFBSSxHQUFDLElBQUksR0FBRyxDQUFDLEdBQUcsR0FBQyxJQUFJLENBQUMsR0FBRyxDQUFDLElBQUksQ0FBQyxHQUFHLENBQUMsTUFBTSxHQUFDLENBQUMsR0FBRyxDQUFDLENBQUMsQ0FBQyxHQUFHLEdBQUcsQ0FBQyxDQUFDLENBQUMscUNBQXFDO1FBRTdHLHFCQUFxQjtRQUNyQixJQUFJLENBQUMsR0FBRyxDQUFDLFNBQVMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxFQUFFLEtBQUssRUFBRSxNQUFNLENBQUMsQ0FBQztRQUN4QyxJQUFJLENBQUMsR0FBRyxDQUFDLFNBQVMsRUFBRSxDQUFDO1FBQ3JCLEtBQUksSUFBSSxDQUFDLEdBQUMsQ0FBQyxFQUFFLENBQUMsR0FBQyxJQUFJLENBQUMsVUFBVSxFQUFFLENBQUMsRUFBRSxFQUFFLENBQUM7WUFDcEMsSUFBTSxDQUFDLEdBQUcsRUFBRSxHQUFHLEtBQUssR0FBRyxJQUFJLENBQUMsWUFBWSxDQUFDLElBQUksQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUM7WUFDcEQsSUFBTSxDQUFDLEdBQUcsRUFBRSxHQUFHLEtBQUssR0FBRyxJQUFJLENBQUMsWUFBWSxDQUFDLElBQUksQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUM7WUFDcEQsSUFBRyxDQUFDLElBQUksQ0FBQztnQkFBRSxJQUFJLENBQUMsR0FBRyxDQUFDLE1BQU0sQ0FBQyxFQUFFLEVBQUUsRUFBRSxDQUFDOztnQkFDN0IsSUFBSSxDQUFDLEdBQUcsQ0FBQyxNQUFNLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDO1FBQzdCLENBQUM7UUFFRCxXQUFXO1FBQ1gsSUFBTSxRQUFRLEdBQUcsSUFBSSxDQUFDLEdBQUcsQ0FBQyxvQkFBb0IsQ0FBQyxFQUFFLEVBQUUsRUFBRSxFQUFFLElBQUksQ0FBQyxLQUFLLEVBQUUsRUFBRSxFQUFFLEVBQUUsRUFBRSxJQUFJLEdBQUMsQ0FBQyxDQUFDLENBQUM7UUFDbkYsUUFBUSxDQUFDLFlBQVksQ0FBQyxDQUFDLEVBQUUsU0FBUyxDQUFDLENBQUM7UUFDcEMsUUFBUSxDQUFDLFlBQVksQ0FBQyxJQUFJLEVBQUUsU0FBUyxDQUFDLENBQUM7UUFDdkMsUUFBUSxDQUFDLFlBQVksQ0FBQyxDQUFDLEVBQUUsU0FBUyxDQUFDLENBQUM7UUFDcEMsSUFBSSxDQUFDLEdBQUcsQ0FBQyxXQUFXLEdBQUcsUUFBUSxDQUFDO1FBQ2hDLElBQUksQ0FBQyxHQUFHLENBQUMsV0FBVyxHQUFHLEdBQUc7UUFDMUIsSUFBSSxDQUFDLEdBQUcsQ0FBQyxNQUFNLEVBQUUsQ0FBQztJQUNwQixDQUFDO0lBRUQsa0NBQU8sR0FBUDtRQUFBLGlCQVVDO1FBVEMsSUFBRyxJQUFJLENBQUMsUUFBUSxJQUFJLElBQUk7WUFBRSxJQUFJLENBQUMsYUFBYSxFQUFFLENBQUM7UUFFL0MsSUFBSSxDQUFDLENBQUMsSUFBSSxDQUFDLENBQUM7UUFDWiw0QkFBNEI7UUFDNUIsSUFBRyxJQUFJLENBQUMsQ0FBQyxHQUFHLElBQUksQ0FBQyxVQUFVO1lBQUUsSUFBSSxDQUFDLGFBQWEsRUFBRSxDQUFDO2FBQzdDLENBQUM7WUFDSixJQUFJLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQztZQUNsQixJQUFJLENBQUMsUUFBUSxHQUFHLE1BQU0sQ0FBQyxVQUFVLENBQUMsY0FBTSxZQUFJLENBQUMsT0FBTyxFQUFFLEVBQWQsQ0FBYyxFQUFFLENBQUMsQ0FBQyxDQUFDO1FBQzdELENBQUM7SUFDSCxDQUFDO0lBRUQsd0NBQWEsR0FBYjtRQUNFLElBQUcsSUFBSSxDQUFDLFFBQVEsSUFBSSxJQUFJLEVBQUUsQ0FBQztZQUN6QixNQUFNLENBQUMsWUFBWSxDQUFDLElBQUksQ0FBQyxRQUFRLENBQUMsQ0FBQztZQUNuQyxJQUFJLENBQUMsUUFBUSxHQUFHLElBQUksQ0FBQztRQUN2QixDQUFDO0lBQ0gsQ0FBQztJQUVELCtCQUFJLEdBQUo7UUFDRSxJQUFNLElBQUksR0FBRyxRQUFRLENBQUMsYUFBYSxDQUFDLEdBQUcsQ0FBQyxDQUFDO1FBQ3pDLElBQUksQ0FBQyxRQUFRLEdBQUcsZ0JBQWdCLENBQUM7UUFDakMsSUFBSSxDQUFDLElBQUksR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDLFNBQVMsRUFBRTtRQUNuQyxJQUFJLENBQUMsS0FBSyxFQUFFLENBQUM7UUFDYixJQUFJLENBQUMsTUFBTSxFQUFFLENBQUM7SUFDaEIsQ0FBQztJQUNILHVCQUFDO0FBQUQsQ0FBQztBQUVELFNBQWdCLGlCQUFpQjtJQUMvQix1QkFBdUI7SUFDdkIsSUFBTSxNQUFNLEdBQXVCLFFBQVEsQ0FBQyxjQUFjLENBQUMsWUFBWSxDQUFDLENBQUM7SUFFekUsSUFBRyxNQUFNLENBQUMsVUFBVSxJQUFJLElBQUksRUFBRSxDQUFDO1FBQzdCLE9BQU87SUFDVCxDQUFDO0lBQ0QsZ0NBQWdDO0lBQ2hDLElBQU0sR0FBRyxHQUFHLE1BQU0sQ0FBQyxVQUFVLENBQUMsSUFBSSxDQUFDLENBQUM7SUFDcEMsSUFBRyxHQUFHLElBQUksSUFBSSxFQUFFLENBQUM7UUFDZixPQUFPO0lBQ1QsQ0FBQztJQUVELHVCQUF1QjtJQUN2QixJQUFNLE9BQU8sR0FBRyxDQUFDLHlDQUFzQixFQUFDLENBQUMsQ0FBQyxFQUFDLE1BQU0sRUFBQyxHQUFHLEVBQUMsTUFBTSxDQUFDLEVBQUUseUNBQXNCLEVBQUMsQ0FBQyxFQUFDLE1BQU0sRUFBQyxHQUFHLEVBQUMsTUFBTSxDQUFDLEVBQUUseUNBQXNCLEVBQUMsSUFBSSxFQUFDLE9BQU8sRUFBQyxHQUFHLEVBQUMsQ0FBQyxDQUFDLENBQUMsQ0FBQztJQUN4SixJQUFNLE9BQU8sR0FBRyxDQUFDLHlDQUFzQixFQUFDLENBQUMsQ0FBQyxFQUFDLE1BQU0sRUFBQyxHQUFHLEVBQUMsTUFBTSxDQUFDLEVBQUUseUNBQXNCLEVBQUMsSUFBSSxFQUFDLE1BQU0sRUFBQyxHQUFHLEVBQUMsTUFBTSxDQUFDLEVBQUUseUNBQXNCLEVBQUMsQ0FBQyxFQUFDLE9BQU8sRUFBQyxHQUFHLEVBQUMsQ0FBQyxDQUFDLENBQUMsQ0FBQztJQUN4SixJQUFNLElBQUksR0FBRyxJQUFJLGdCQUFnQixDQUFDLE1BQU0sRUFBRSxHQUFHLEVBQUUsT0FBTyxFQUFFLE9BQU8sQ0FBQyxDQUFDO0lBRWpFLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxRQUFRLEVBQUUsY0FBTSxXQUFJLENBQUMsTUFBTSxFQUFFLEVBQWIsQ0FBYSxFQUFFLEtBQUssQ0FBQyxDQUFDO0lBQzlELElBQUksQ0FBQyxNQUFNLEVBQUUsQ0FBQztJQUVkLGNBQWM7SUFDZCw4REFBOEQ7SUFDN0QsTUFBYyxDQUFDLG1CQUFtQixHQUFHLGNBQU0sV0FBSSxFQUFKLENBQUksQ0FBQztBQUNuRCxDQUFDOzs7Ozs7O1VDbEhEO1VBQ0E7O1VBRUE7VUFDQTtVQUNBO1VBQ0E7VUFDQTtVQUNBO1VBQ0E7VUFDQTtVQUNBO1VBQ0E7VUFDQTtVQUNBO1VBQ0E7O1VBRUE7VUFDQTs7VUFFQTtVQUNBO1VBQ0E7Ozs7O1dDdEJBO1dBQ0E7V0FDQTtXQUNBLHVEQUF1RCxpQkFBaUI7V0FDeEU7V0FDQSxnREFBZ0QsYUFBYTtXQUM3RDs7Ozs7Ozs7Ozs7QUNOYTs7QUFDYiwyR0FBNEQ7QUFDNUQsK0NBQStDO0FBQy9DLDREQUE0RDtBQUM1RCw2REFBdUI7QUFFdkI7O0dBRUc7QUFDSCxTQUFTLHNCQUFzQjtJQUM3QixJQUFNLFNBQVMsR0FBRyxDQUFDLFNBQVMsRUFBRSxNQUFNLEVBQUUsU0FBUyxFQUFFLFNBQVMsQ0FBQyxDQUFDO0lBQzVELElBQU0sR0FBRyxHQUFHLENBQUMsSUFBSSxJQUFJLEVBQUUsQ0FBQyxDQUFDLFdBQVcsRUFBRSxHQUFHLElBQUksQ0FBQztJQUM5QyxJQUFNLFFBQVEsR0FBRyxhQUFhLENBQUM7SUFFL0IsSUFBTSxLQUFLLEdBQUcsUUFBUSxDQUFDLGNBQWMsQ0FBQyxVQUFVLENBQUMsQ0FBQztJQUNsRCxJQUFNLEtBQUssR0FBRyxRQUFRLENBQUMsY0FBYyxDQUFDLFVBQVUsQ0FBQyxDQUFDO0lBQ2xELElBQU0sU0FBUyxHQUFHLFFBQVEsQ0FBQyxjQUFjLENBQUMsYUFBYSxDQUFDLENBQUM7SUFFekQsSUFBSSxLQUFLLElBQUksSUFBSTtRQUFHLEtBQUssQ0FBQyxXQUFXLEdBQUcsR0FBRyxDQUFDLFFBQVEsRUFBRSxDQUFDO0lBQ3ZELElBQUksS0FBSyxJQUFJLElBQUk7UUFBRyxLQUFLLENBQUMsV0FBVyxHQUFHLFFBQVEsQ0FBQztJQUNqRCxJQUFJLFNBQVMsSUFBSSxJQUFJLEVBQUcsQ0FBQztRQUN2QixJQUFNLEdBQUcsR0FBRyxJQUFJLENBQUMsS0FBSyxDQUFDLENBQUMsU0FBUyxDQUFDLE1BQU0sR0FBRyxDQUFDLENBQUMsR0FBRyxJQUFJLENBQUMsTUFBTSxFQUFFLENBQUMsQ0FBQztRQUMvRCxJQUFNLFFBQVEsR0FBRyxTQUFTLENBQUMsR0FBRyxDQUFDLENBQUM7UUFDaEMsSUFBSSxRQUFRLElBQUksSUFBSTtZQUFFLFNBQVMsQ0FBQyxXQUFXLEdBQUcsUUFBUSxDQUFDO0lBQ3pELENBQUM7QUFDSCxDQUFDO0FBRUQsU0FBUyxJQUFJO0lBQ1gsT0FBTyxDQUFDLEdBQUcsQ0FBQyxRQUFRLENBQUMsQ0FBQztJQUN0QixzQkFBc0IsRUFBRSxDQUFDO0lBQ3pCLGtDQUFpQixHQUFFLENBQUM7QUFDdEIsQ0FBQztBQUVELE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxrQkFBa0IsRUFBRSxJQUFJLEVBQUUsRUFBQyxJQUFJLEVBQUUsSUFBSSxFQUFDLENBQUMsQ0FBQyIsInNvdXJjZXMiOlsid2VicGFjazovL3BlcnNvbmFsX3NpdGUvLi9zcmMvc3R5bGVzLmNzcz8xNTUzIiwid2VicGFjazovL3BlcnNvbmFsX3NpdGUvLi9zcmMvanMvY29tcG9uZW50cy9IYXJtb25vZ3JhcGgudHMiLCJ3ZWJwYWNrOi8vcGVyc29uYWxfc2l0ZS8uL3NyYy9qcy9jb21wb25lbnRzL2JhY2tncm91bmQudHMiLCJ3ZWJwYWNrOi8vcGVyc29uYWxfc2l0ZS93ZWJwYWNrL2Jvb3RzdHJhcCIsIndlYnBhY2s6Ly9wZXJzb25hbF9zaXRlL3dlYnBhY2svcnVudGltZS9tYWtlIG5hbWVzcGFjZSBvYmplY3QiLCJ3ZWJwYWNrOi8vcGVyc29uYWxfc2l0ZS8uL3NyYy9qcy9ibG9nLnRzIl0sInNvdXJjZXNDb250ZW50IjpbIi8vIGV4dHJhY3RlZCBieSBtaW5pLWNzcy1leHRyYWN0LXBsdWdpblxuZXhwb3J0IHt9OyIsIid1c2Ugc3RyaWN0JztcblxuZXhwb3J0IHR5cGUgUGVuZHVsdW1QYXJhbXMgPSB7XG4gIGZyZXF1ZW5jeTogbnVtYmVyLFxuICBwaGFzZTogbnVtYmVyLFxuICBhbXBsaXR1ZGU6IG51bWJlcixcbiAgaGFsZmxpZmU6IG51bWJlclxufVxuXG5leHBvcnQgZnVuY3Rpb24gZ2VuZXJhdGVQZW5kdWx1bVBhcmFtcyhmcmVxdWVuY3k6bnVtYmVyLCBwaGFzZTpudW1iZXIsIGFtcGxpdHVkZTpudW1iZXIsIGhhbGZsaWZlOm51bWJlcik6IFBlbmR1bHVtUGFyYW1zIHtcbiAgcmV0dXJuIHtcbiAgICBmcmVxdWVuY3ksXG4gICAgcGhhc2UsXG4gICAgYW1wbGl0dWRlLFxuICAgIGhhbGZsaWZlIFxuICB9IFxufVxuXG5jbGFzcyBQZW5kdWx1bSB7XG4gIGZ1bmM6ICh4OiBudW1iZXIpID0+IG51bWJlcjtcbiAgZnJlcXVlbmN5OiBudW1iZXI7XG4gIHBoYXNlOiBudW1iZXI7XG4gIGFtcGxpdHVkZTogbnVtYmVyO1xuICBkYW1waW5nOiBudW1iZXI7XG5cbiAgY29uc3RydWN0b3Iob3B0aW9uczogUGVuZHVsdW1QYXJhbXMsIGZ1bmMgPSBNYXRoLnNpbikge1xuICAgIGNvbnN0IHsgZnJlcXVlbmN5LCBwaGFzZSwgYW1wbGl0dWRlLCBoYWxmbGlmZSB9ID0gb3B0aW9ucztcbiAgICB0aGlzLmZ1bmMgPSBmdW5jO1xuICAgIHRoaXMuZnJlcXVlbmN5ID0gdGhpcy50b1JhZGlhbnMoZnJlcXVlbmN5KTtcbiAgICB0aGlzLnBoYXNlID0gcGhhc2U7XG4gICAgdGhpcy5hbXBsaXR1ZGUgPSBhbXBsaXR1ZGU7XG4gICAgdGhpcy5kYW1waW5nID0gaGFsZmxpZmU7XG4gIH1cblxuICBzZXQgc2V0RnJlcXVlbmN5KGY6IG51bWJlcikge1xuICAgIHRoaXMuZnJlcXVlbmN5ID0gZjtcbiAgfVxuXG4gIHRvUmFkaWFucyh2OiBudW1iZXIpIHtcbiAgICByZXR1cm4gdiAqIE1hdGguUEkgLyAxODA7XG4gIH1cblxuICBnZXRWYWx1ZShpOm51bWJlciwgdDpudW1iZXIpOiBudW1iZXIge1xuICAgIGNvbnN0IHBoYXNlID0gdGhpcy50b1JhZGlhbnModCAqIHRoaXMucGhhc2UpO1xuICAgIHJldHVybiB0aGlzLmFtcGxpdHVkZSAqIE1hdGguc2luKGkgKiB0aGlzLmZyZXF1ZW5jeSArIHBoYXNlKSpNYXRoLmV4cCgtKHRoaXMuZGFtcGluZyppKSk7XG4gIH1cbn1cblxuY2xhc3MgSGFybW9ub2dyYXBoIHtcbiAgLyoqXG4gICAqIEEgaGFybW9ub2dyYXBoIGNyZWF0ZXMgaXRzIGZpZ3VyZXMgdXNpbmcgdGhlIG1vdmVtZW50cyBvZiBkYW1wZWQgcGVuZHVsdW1zLiBUaGUgbW92ZW1lbnQgb2YgYSBkYW1wZWQgcGVuZHVsdW0gaXMgZGVzY3JpYmVkIGJ5IHRoZSBlcXVhdGlvblxuICAgKiB4KHQpPUEqc2luKHRmK3ApZV57LWR0fVxuICAgKiBpbiB3aGljaDpcbiAgICogICBmIHJlcHJlc2VudHMgZnJlcXVlbmN5LFxuICAgKiAgIHAgcmVwcmVzZW50cyBwaGFzZSxcbiAgICogICBBIHJlcHJlc2VudHMgYW1wbGl0dWRlLFxuICAgKiAgIGQgcmVwcmVzZW50cyBkYW1waW5nXG4gICAqICAgdCByZXByZXNlbnRzIHRpbWUuXG4gICAqL1xuXG4gIGdldFg6IChpOiBudW1iZXIsIHQ6IG51bWJlcikgPT4gbnVtYmVyO1xuICBnZXRZOiAoaTogbnVtYmVyLCB0Om51bWJlcikgPT4gbnVtYmVyO1xuXG4gIGNvbnN0cnVjdG9yKFxuICAgIHhQYXJhbXM6IFBlbmR1bHVtUGFyYW1zW10sIFxuICAgIHlQYXJhbXM6IFBlbmR1bHVtUGFyYW1zW10sIFxuICAgIC8vIHJvdGF0aW5nOiBQZW5kdWx1bVBhcmFtcz9cbiAgKSB7XG4gICAgY29uc3QgeFBlbmR1bHVtcyA9IHhQYXJhbXMubWFwKHBhcmFtID0+IG5ldyBQZW5kdWx1bShwYXJhbSkpO1xuICAgIGNvbnN0IHlQZW5kdWx1bXMgPSB5UGFyYW1zLm1hcChwYXJhbSA9PiBuZXcgUGVuZHVsdW0ocGFyYW0sIE1hdGguY29zKSk7XG5cbiAgICB0aGlzLmdldFggPSBmdW5jdGlvbihpLCB0KSB7XG4gICAgICBjb25zdCB2YWx1ZXMgPSB4UGVuZHVsdW1zLm1hcChwZW5kID0+IHBlbmQuZ2V0VmFsdWUoaSwgdCkpO1xuICAgICAgcmV0dXJuIHZhbHVlcy5yZWR1Y2UoKHZhbCwgc3VtKSA9PiB2YWwgKyBzdW0pO1xuICAgIH1cblxuICAgIHRoaXMuZ2V0WSA9IGZ1bmN0aW9uKGksIHQpIHtcbiAgICAgIGNvbnN0IHZhbHVlcyA9IHlQZW5kdWx1bXMubWFwKHBlbmQgPT4gcGVuZC5nZXRWYWx1ZShpLCB0KSk7XG4gICAgICByZXR1cm4gdmFsdWVzLnJlZHVjZSgodmFsLCBzdW0pID0+IHZhbCArIHN1bSk7XG4gICAgfVxuICB9XG59XG5cbmV4cG9ydCBkZWZhdWx0IEhhcm1vbm9ncmFwaDsiLCIndXNlIHN0cmljdCc7XG5pbXBvcnQgSGFybW9ub2dyYXBoIGZyb20gJy4vSGFybW9ub2dyYXBoJztcbmltcG9ydCB7IGdlbmVyYXRlUGVuZHVsdW1QYXJhbXMsIFBlbmR1bHVtUGFyYW1zIH0gZnJvbSAnLi9IYXJtb25vZ3JhcGgnO1xuXG5jbGFzcyBIYXJtb25vZ3JhcGhWaWV3IHtcbiAgLyoqXG4gICAqIFVzZWQgdG8gcmVuZGVyIHRoZSBoYXJtb25vZ3JhcGggb24gdGhlIGNhbnZhcy4gXG4gICAqL1xuICBudW1fcG9pbnRzID0gMTAwMDBcbiAgbGltaXQgPSAyMDtcbiAgdCA9IDE7ICAvLyBUaGUgdGltZXIgZm9yIHRoZSBjdXJyZW50IHN0YXRlIG9mIGFuaW1hdGlvblxuICBoYXJtb25vZ3JhcGg6IEhhcm1vbm9ncmFwaDtcbiAgY3R4OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQ7XG4gIGNhbnZhczogSFRNTENhbnZhc0VsZW1lbnQ7XG4gIHRpbWVyUmVmOiBudW1iZXIgfCBudWxsID0gbnVsbDtcblxuICBjb25zdHJ1Y3RvcihcbiAgICBjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50LCBcbiAgICBjb250ZXh0OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQsXG4gICAgeFBhcmFtczogUGVuZHVsdW1QYXJhbXNbXSxcbiAgICB5UGFyYW1zOiBQZW5kdWx1bVBhcmFtc1tdXG4gICkge1xuICAgIHRoaXMuY3R4ID0gY29udGV4dDtcbiAgICB0aGlzLmNhbnZhcyA9IGNhbnZhcztcbiAgICB0aGlzLmhhcm1vbm9ncmFwaCA9IG5ldyBIYXJtb25vZ3JhcGgoeFBhcmFtcywgeVBhcmFtcyk7XG4gIH1cblxuICAvLyBUT0RPOiBkZWJvdW5jZVxuICByZXNpemUoKSB7XG4gICAgdGhpcy5jYW52YXMud2lkdGggPSB3aW5kb3cuaW5uZXJXaWR0aDtcbiAgICB0aGlzLmNhbnZhcy5oZWlnaHQgPSB3aW5kb3cuaW5uZXJIZWlnaHQ7XG4gICAgdGhpcy5hbmltYXRlKCk7XG4gIH1cblxuICBkcmF3KHQ6bnVtYmVyKSB7XG4gICAgY29uc3Qgd2lkdGggPSB0aGlzLmNhbnZhcy53aWR0aDtcbiAgICBjb25zdCBoZWlnaHQgPSB0aGlzLmNhbnZhcy5oZWlnaHQ7XG4gICAgY29uc3QgY3ggPSB3aWR0aC84O1xuICAgIGNvbnN0IGN5ID0gaGVpZ2h0Lzg7XG4gICAgY29uc3Qgc2l6ZSA9IE1hdGgubWluKHdpZHRoLCBoZWlnaHQpO1xuICAgIGNvbnN0IHNjYWxlID0gMS40NSpzaXplIC8gKDgwMCpNYXRoLmFicyhNYXRoLnNpbigwLjAwMDgqdCArIDIpKSArIDQwMCk7IC8vIFRoZSBmdW5jdGlvbiBkaWN0YXRlcyB0aGUgZGlsYXRpb25cbiAgICBcbiAgICAvLyBEcmF3aW5nIHRoZSBwb2ludHNcbiAgICB0aGlzLmN0eC5jbGVhclJlY3QoMCwgMCwgd2lkdGgsIGhlaWdodCk7XG4gICAgdGhpcy5jdHguYmVnaW5QYXRoKCk7XG4gICAgZm9yKGxldCBpPTA7IGk8dGhpcy5udW1fcG9pbnRzOyBpKyspIHtcbiAgICAgIGNvbnN0IHggPSBjeCArIHNjYWxlICogdGhpcy5oYXJtb25vZ3JhcGguZ2V0WChpLCB0KTtcbiAgICAgIGNvbnN0IHkgPSBjeSArIHNjYWxlICogdGhpcy5oYXJtb25vZ3JhcGguZ2V0WShpLCB0KTtcbiAgICAgIGlmKGkgPD0gMSkgdGhpcy5jdHgubW92ZVRvKGN4LCBjeSlcbiAgICAgIGVsc2UgdGhpcy5jdHgubGluZVRvKHgsIHkpO1xuICAgIH1cblxuICAgIC8vIENvbG9yaW5nXG4gICAgY29uc3QgZ3JhZGllbnQgPSB0aGlzLmN0eC5jcmVhdGVSYWRpYWxHcmFkaWVudChjeCwgY3ksIHRoaXMubGltaXQsIGN4LCBjeSwgc2l6ZS8yKTtcbiAgICBncmFkaWVudC5hZGRDb2xvclN0b3AoMCwgJyM4MzNhYjQnKTtcbiAgICBncmFkaWVudC5hZGRDb2xvclN0b3AoMC40NSwgJyNmZDFkMWQnKTtcbiAgICBncmFkaWVudC5hZGRDb2xvclN0b3AoMSwgJyNmY2IwNDUnKTtcbiAgICB0aGlzLmN0eC5zdHJva2VTdHlsZSA9IGdyYWRpZW50O1xuICAgIHRoaXMuY3R4Lmdsb2JhbEFscGhhID0gMC4zXG4gICAgdGhpcy5jdHguc3Ryb2tlKCk7XG4gIH1cblxuICBhbmltYXRlKCkge1xuICAgIGlmKHRoaXMudGltZXJSZWYgIT0gbnVsbCkgdGhpcy5zdG9wQW5pbWF0aW5nKCk7XG5cbiAgICB0aGlzLnQgKz0gMTtcbiAgICAvLyBSZXNldCBpZiB3ZSBnZXQgdG9vIGxhcmdlXG4gICAgaWYodGhpcy50ID4gdGhpcy5udW1fcG9pbnRzKSB0aGlzLnN0b3BBbmltYXRpbmcoKTtcbiAgICBlbHNlIHtcbiAgICAgIHRoaXMuZHJhdyh0aGlzLnQpO1xuICAgICAgdGhpcy50aW1lclJlZiA9IHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IHRoaXMuYW5pbWF0ZSgpLCAxKTtcbiAgICB9XG4gIH1cblxuICBzdG9wQW5pbWF0aW5nKCkge1xuICAgIGlmKHRoaXMudGltZXJSZWYgIT0gbnVsbCkge1xuICAgICAgd2luZG93LmNsZWFyVGltZW91dCh0aGlzLnRpbWVyUmVmKTtcbiAgICAgIHRoaXMudGltZXJSZWYgPSBudWxsO1xuICAgIH1cbiAgfVxuXG4gIHNhdmUoKSB7XG4gICAgY29uc3QgbGluayA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2EnKTtcbiAgICBsaW5rLmRvd25sb2FkID0gJ2JhY2tncm91bmQucG5nJztcbiAgICBsaW5rLmhyZWYgPSB0aGlzLmNhbnZhcy50b0RhdGFVUkwoKVxuICAgIGxpbmsuY2xpY2soKTtcbiAgICBsaW5rLnJlbW92ZSgpO1xuICB9XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBzdGFydEhhcm1vbm9ncmFwaCgpOnZvaWQge1xuICAvLyBGZXRjaCBDYW52YXMgZWxlbWVudFxuICBjb25zdCBjYW52YXMgPSA8SFRNTENhbnZhc0VsZW1lbnQ+IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdiYWNrZ3JvdW5kJyk7XG5cbiAgaWYoY2FudmFzLmdldENvbnRleHQgPT0gbnVsbCkge1xuICAgIHJldHVybjtcbiAgfVxuICAvLyBHZXQgdGhlIGNvbnRleHQgb2YgdGhlIGNhbnZhc1xuICBjb25zdCBjdHggPSBjYW52YXMuZ2V0Q29udGV4dCgnMmQnKTtcbiAgaWYoY3R4ID09IG51bGwpIHtcbiAgICByZXR1cm47XG4gIH1cblxuICAvLyBJbml0aWFsaXplIHZhcmlhYmxlc1xuICBjb25zdCB4UGFyYW1zID0gW2dlbmVyYXRlUGVuZHVsdW1QYXJhbXMoLTMsMC4wMTAxLDMyMCwwLjAwMDEpLCBnZW5lcmF0ZVBlbmR1bHVtUGFyYW1zKDIsMC4wNzMxLDE1MCwwLjAwMDEpLCBnZW5lcmF0ZVBlbmR1bHVtUGFyYW1zKDQuMDEsMC4wMDEzNCwyMDAsMCldO1xuICBjb25zdCB5UGFyYW1zID0gW2dlbmVyYXRlUGVuZHVsdW1QYXJhbXMoLTMsMC4wMTAxLDEwMCwwLjAwMDEpLCBnZW5lcmF0ZVBlbmR1bHVtUGFyYW1zKDIuMDEsMC4wNzMxLDEwMCwwLjAwMDEpLCBnZW5lcmF0ZVBlbmR1bHVtUGFyYW1zKDQsMC4wMDEzNCwyMDAsMCldO1xuICBjb25zdCBoYXJtID0gbmV3IEhhcm1vbm9ncmFwaFZpZXcoY2FudmFzLCBjdHgsIHhQYXJhbXMsIHlQYXJhbXMpO1xuXG4gIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdyZXNpemUnLCAoKSA9PiBoYXJtLnJlc2l6ZSgpLCBmYWxzZSk7XG4gIGhhcm0ucmVzaXplKCk7XG5cbiAgLy8gRWFzdGVyIEVnZyFcbiAgLy8gZXNsaW50LWRpc2FibGUtbmV4dC1saW5lIEB0eXBlc2NyaXB0LWVzbGludC9uby1leHBsaWNpdC1hbnlcbiAgKHdpbmRvdyBhcyBhbnkpLmdldEhhcm1vbm9ncmFwaFZpZXcgPSAoKSA9PiBoYXJtO1xufVxuIiwiLy8gVGhlIG1vZHVsZSBjYWNoZVxudmFyIF9fd2VicGFja19tb2R1bGVfY2FjaGVfXyA9IHt9O1xuXG4vLyBUaGUgcmVxdWlyZSBmdW5jdGlvblxuZnVuY3Rpb24gX193ZWJwYWNrX3JlcXVpcmVfXyhtb2R1bGVJZCkge1xuXHQvLyBDaGVjayBpZiBtb2R1bGUgaXMgaW4gY2FjaGVcblx0dmFyIGNhY2hlZE1vZHVsZSA9IF9fd2VicGFja19tb2R1bGVfY2FjaGVfX1ttb2R1bGVJZF07XG5cdGlmIChjYWNoZWRNb2R1bGUgIT09IHVuZGVmaW5lZCkge1xuXHRcdHJldHVybiBjYWNoZWRNb2R1bGUuZXhwb3J0cztcblx0fVxuXHQvLyBDcmVhdGUgYSBuZXcgbW9kdWxlIChhbmQgcHV0IGl0IGludG8gdGhlIGNhY2hlKVxuXHR2YXIgbW9kdWxlID0gX193ZWJwYWNrX21vZHVsZV9jYWNoZV9fW21vZHVsZUlkXSA9IHtcblx0XHQvLyBubyBtb2R1bGUuaWQgbmVlZGVkXG5cdFx0Ly8gbm8gbW9kdWxlLmxvYWRlZCBuZWVkZWRcblx0XHRleHBvcnRzOiB7fVxuXHR9O1xuXG5cdC8vIEV4ZWN1dGUgdGhlIG1vZHVsZSBmdW5jdGlvblxuXHRfX3dlYnBhY2tfbW9kdWxlc19fW21vZHVsZUlkXS5jYWxsKG1vZHVsZS5leHBvcnRzLCBtb2R1bGUsIG1vZHVsZS5leHBvcnRzLCBfX3dlYnBhY2tfcmVxdWlyZV9fKTtcblxuXHQvLyBSZXR1cm4gdGhlIGV4cG9ydHMgb2YgdGhlIG1vZHVsZVxuXHRyZXR1cm4gbW9kdWxlLmV4cG9ydHM7XG59XG5cbiIsIi8vIGRlZmluZSBfX2VzTW9kdWxlIG9uIGV4cG9ydHNcbl9fd2VicGFja19yZXF1aXJlX18uciA9IChleHBvcnRzKSA9PiB7XG5cdGlmKHR5cGVvZiBTeW1ib2wgIT09ICd1bmRlZmluZWQnICYmIFN5bWJvbC50b1N0cmluZ1RhZykge1xuXHRcdE9iamVjdC5kZWZpbmVQcm9wZXJ0eShleHBvcnRzLCBTeW1ib2wudG9TdHJpbmdUYWcsIHsgdmFsdWU6ICdNb2R1bGUnIH0pO1xuXHR9XG5cdE9iamVjdC5kZWZpbmVQcm9wZXJ0eShleHBvcnRzLCAnX19lc01vZHVsZScsIHsgdmFsdWU6IHRydWUgfSk7XG59OyIsIid1c2Ugc3RyaWN0JztcbmltcG9ydCB7IHN0YXJ0SGFybW9ub2dyYXBoIH0gZnJvbSAnLi9jb21wb25lbnRzL2JhY2tncm91bmQnO1xuLy8gSW1wb3J0aW5nIENTUyBzbyBpdCBnZXRzIGFkZGVkIHRvIGh0bWwgZmlsZXNcbi8vIFRPRE86IE1ha2UgdGhpcyBzbyBpdCByZWFkcyBjc3MgZnJvbSB0aGUgYWN0dWFsIGh0bWwgcGFnZVxuaW1wb3J0ICcuLi9zdHlsZXMuY3NzJztcblxuLyoqXG4gKiBBZGRzIGR5bmFtaWMgaW5mb3JtYXRpb24gdG8gdGhlIHdlbGNvbWUgYmx1cmIuXG4gKi9cbmZ1bmN0aW9uIGluaXRpYWxpemVXZWxjb21lQmx1cmIoKSB7XG4gIGNvbnN0IGdyZWV0aW5ncyA9IFsnTWFidWhheScsICfjgojjgYbjgZPjgZ0nLCAnQm9uam91cicsICdXZWxjb21lJ107XG4gIGNvbnN0IGFnZSA9IChuZXcgRGF0ZSgpKS5nZXRGdWxsWWVhcigpIC0gMTk5ODtcbiAgY29uc3QgbG9jYXRpb24gPSAnUGhpbGlwcGluZXMnO1xuXG4gIGNvbnN0IGFnZUVsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2N1cnItYWdlJyk7XG4gIGNvbnN0IGxvY0VsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2N1cnItbG9jJyk7XG4gIGNvbnN0IHdlbGNvbWVFbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd3ZWxjb21lLW1zZycpO1xuXG4gIGlmIChhZ2VFbCAhPSBudWxsICkgYWdlRWwudGV4dENvbnRlbnQgPSBhZ2UudG9TdHJpbmcoKTtcbiAgaWYgKGxvY0VsICE9IG51bGwgKSBsb2NFbC50ZXh0Q29udGVudCA9IGxvY2F0aW9uO1xuICBpZiAod2VsY29tZUVsICE9IG51bGwgKSB7XG4gICAgY29uc3QgaW5kID0gTWF0aC5yb3VuZCgoZ3JlZXRpbmdzLmxlbmd0aCAtIDEpICogTWF0aC5yYW5kb20oKSk7XG4gICAgY29uc3QgZ3JlZXRpbmcgPSBncmVldGluZ3NbaW5kXTtcbiAgICBpZiAoZ3JlZXRpbmcgIT0gbnVsbCkgd2VsY29tZUVsLnRleHRDb250ZW50ID0gZ3JlZXRpbmc7XG4gIH0gIFxufVxuXG5mdW5jdGlvbiBtYWluKCkge1xuICBjb25zb2xlLmxvZygnYmxvZ3MhJyk7XG4gIGluaXRpYWxpemVXZWxjb21lQmx1cmIoKTtcbiAgc3RhcnRIYXJtb25vZ3JhcGgoKTtcbn1cblxud2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ0RPTUNvbnRlbnRMb2FkZWQnLCBtYWluLCB7b25jZTogdHJ1ZX0pOyJdLCJuYW1lcyI6W10sInNvdXJjZVJvb3QiOiIifQ==