const trailRules = Object.freeze({donuts: 12, seconds: 90});
const trailDigits = new Intl.NumberFormat('fa-IR');

document.addEventListener('DOMContentLoaded', () => {
    for (const element of document.querySelectorAll('[data-rule]')) {
        element.textContent = trailDigits.format(trailRules[element.dataset.rule]);
    }
});
