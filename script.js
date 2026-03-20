// Sound Synthesizer Engine
let isMuted = false;
const Sound = {
    ctx: null,
    init: function () {
        if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (this.ctx.state === 'suspended') this.ctx.resume();
    },
    playTone: function (freq, type, duration, vol = 0.1) {
        if (isMuted) return;
        this.init();
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

        gain.gain.setValueAtTime(0, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(vol, this.ctx.currentTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    },
    click: () => Sound.playTone(600, 'sine', 0.1, 0.05),
    error: () => {
        Sound.playTone(150, 'sawtooth', 0.3, 0.1);
        setTimeout(() => Sound.playTone(100, 'sawtooth', 0.4, 0.1), 150);
    },
    spinTick: () => Sound.playTone(800, 'triangle', 0.05, 0.02),
    reelStop: () => {
        Sound.playTone(150, 'square', 0.15, 0.08);
        Sound.playTone(100, 'sine', 0.2, 0.08);
    },
    win: () => {
        const notes = [523.25, 659.25, 783.99, 1046.50];
        notes.forEach((freq, i) => {
            setTimeout(() => Sound.playTone(freq, 'sine', 0.4, 0.1), i * 100);
        });
    },
    bigWin: () => {
        for (let i = 0; i < 15; i++) {
            setTimeout(() => {
                Sound.playTone(400 + (i % 2) * 200, 'square', 0.15, 0.08);
            }, i * 120);
        }
    },
    bonusTrigger: () => {
        for (let i = 0; i < 20; i++) {
            setTimeout(() => Sound.playTone(300 + i * 50, 'sine', 0.1, 0.1), i * 60);
        }
    },
    cash: () => {
        Sound.playTone(800, 'square', 0.1, 0.05);
        setTimeout(() => Sound.playTone(1200, 'sine', 0.5, 0.1), 80);
    },
    countTick: () => {
        if (Math.random() < 0.3) Sound.playTone(800 + Math.random() * 200, 'sine', 0.05, 0.02);
    },
    countEnd: () => {
        Sound.playTone(400, 'square', 0.1, 0.1);
        setTimeout(() => Sound.playTone(800, 'sine', 0.5, 0.2), 100);
    },
    musicInterval: null,
    playMusic: () => {
        if (Sound.musicInterval) clearInterval(Sound.musicInterval);
        const bassNotes = [110, 110, 130.81, 146.83]; // A2, A2, C3, D3
        let noteIdx = 0;
        Sound.musicInterval = setInterval(() => {
            if (isMuted) return;
            Sound.playTone(bassNotes[noteIdx % 4], 'sawtooth', 0.2, 0.05);
            if (noteIdx % 2 === 0) Sound.playTone(220, 'square', 0.1, 0.02);
            noteIdx++;
        }, 200);
    },
    stopMusic: () => {
        if (Sound.musicInterval) {
            clearInterval(Sound.musicInterval);
            Sound.musicInterval = null;
        }
    }
};

const symbolsList = [
    { icon: '🍒', multiplier: 2 },
    { icon: '🍋', multiplier: 3 },
    { icon: '🍉', multiplier: 4 },
    { icon: '🍇', multiplier: 5 },
    { icon: '🔔', multiplier: 10 },
    { icon: '💎', multiplier: 20 },
    { icon: '7️⃣', multiplier: 50 }
];

// --- RTP & Volatility Engine ---
const SlotEngine = {
    targetRTP: 0.96, // Base target RTP
    accumulatedWager: parseInt(localStorage.getItem('slot_accumulatedWager')) || 0,
    sessionWager: 0,
    sessionWin: 0,
    cooldownSpins: 0,
    bonusThreshold: 500000, // Amount to lose before turning "HOT"

    getCurrentState: function () {
        if (this.cooldownSpins > 0) return 'COLD';
        if (this.accumulatedWager > this.bonusThreshold) return 'HOT';
        return 'NORMAL';
    },

    logMetrics: function () {
        const state = this.getCurrentState();
        const rtp = this.sessionWager > 0 ? ((this.sessionWin / this.sessionWager) * 100).toFixed(2) + '%' : '0%';
        console.log(`🎰 [SlotEngine] State: ${state} | Cooldown: ${this.cooldownSpins} | Acc. L-Wager: $${this.accumulatedWager} | Session RTP: ${rtp}`);
        localStorage.setItem('slot_accumulatedWager', this.accumulatedWager);
    },

    registerWager: function (amount) {
        this.sessionWager += amount;
        if (this.cooldownSpins > 0) {
            this.cooldownSpins--;
        } else {
            this.accumulatedWager += amount;
        }
        this.logMetrics();
    },

    registerWin: function (amount, isBigWin, isBonus) {
        this.sessionWin += amount;
        if (isBigWin || isBonus) {
            this.accumulatedWager = 0;
            this.cooldownSpins = 20;
            console.log(`🎰 [SlotEngine] BIG WIN/BONUS DETECTED! Entering COOLDOWN mode.`);
        } else if (amount > 0) {
            this.accumulatedWager = Math.max(0, this.accumulatedWager - (amount * 0.5));
        }
        this.logMetrics();
    },

    getWeights: function (isFreeSpin) {
        const state = this.getCurrentState();
        if (isFreeSpin) return [20, 20, 18, 15, 10, 10, 7]; // Huge odds for 💎 and 7️⃣
        if (state === 'COLD') return [45, 30, 15, 5, 3, 2, 0];
        if (state === 'HOT') return [25, 25, 20, 15, 8, 5, 2];
        return [35, 25, 20, 10, 6, 3, 1];
    }
};

// Base Variables
let balance = parseInt(localStorage.getItem('casinoBalance'));
if (isNaN(balance) || balance < 0) {
    balance = 1000000;
    localStorage.setItem('casinoBalance', balance);
}

const betValues = [100, 200, 300, 500, 1000, 1500, 2000, 2500, 5000, 10000, 20000, 25000];
let currentBetIndex = 0;
let currentBet = betValues[currentBetIndex];

let isSpinning = false;
let currentGrid = [];
let freeSpins = 0;
let forcePattern = null;
let isCurrentSpinFree = false;
let autoSpinsLeft = 0;
let accumulatedBonus = 0;
let isTurboActive = false;
let turboLocked = false;
let isBonusBuyActive = false;

// Format Currency
const formatMoney = (amount) => {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);
};

// Generic Number Animator
const animateValue = (element, start, end, duration, formatFn, onComplete) => {
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);

        // easeOutQuart interpolation
        const easeProgress = 1 - Math.pow(1 - progress, 4);
        const current = Math.floor(easeProgress * (end - start) + start);

        element.textContent = formatFn ? formatFn(current) : current;

        // Dynamic scaling
        element.style.transform = `scale(${1 + (progress * 0.2)})`;

        // Synthetic fast count tick
        Sound.countTick();

        if (progress < 1) {
            window.requestAnimationFrame(step);
        } else {
            element.style.transform = `scale(1.1) rotate(-2deg)`;
            setTimeout(() => { element.style.transform = `scale(1) rotate(0deg)`; }, 200);
            Sound.countEnd();
            if (onComplete) onComplete();
        }
    };
    window.requestAnimationFrame(step);
};

// DOM Elements
const balanceEl = document.getElementById('balance');
const winAmountEl = document.getElementById('win-amount');
const messageArea = document.getElementById('message-area');
const btnSpin = document.getElementById('btn-spin');
const btnBetUp = document.getElementById('btn-bet-up');
const btnBetDown = document.getElementById('btn-bet-down');
const btnBetMax = document.getElementById('btn-bet-max');
const betDisplayVal = document.getElementById('bet-display-val');

const btnAuto = document.getElementById('btn-auto');
const autoSpinModal = document.getElementById('auto-spin-modal');
const btnCloseAuto = document.getElementById('btn-close-auto');

const btnBuyBonus = document.getElementById('btn-buy-bonus');
const bonusCostEl = document.getElementById('bonus-cost');
const btnMute = document.getElementById('btn-mute');

const fsDisplay = document.getElementById('free-spins-display');
const bonusAccumValEl = document.getElementById('bonus-accum-val');
const fsCount = document.getElementById('fs-count');

const reels = [
    document.getElementById('reel-0').querySelector('.reel-inner'),
    document.getElementById('reel-1').querySelector('.reel-inner'),
    document.getElementById('reel-2').querySelector('.reel-inner')
];

const paytableModal = document.getElementById('paytable-modal');
const btnInfo = document.getElementById('btn-info');
const btnCloseModal = document.getElementById('btn-close-modal');

// Modals logic
if (btnInfo) btnInfo.addEventListener('click', () => { Sound.click(); paytableModal.classList.remove('hidden'); });
if (btnCloseModal) btnCloseModal.addEventListener('click', () => { Sound.click(); paytableModal.classList.add('hidden'); });
if (btnCloseAuto) btnCloseAuto.addEventListener('click', () => { Sound.click(); autoSpinModal.classList.add('hidden'); });

if (btnMute) {
    btnMute.addEventListener('click', () => {
        isMuted = !isMuted;
        btnMute.textContent = isMuted ? '🔇' : '🔊';
        if (!isMuted) Sound.click();
        else Sound.stopMusic(); // mute immediately stops music
    });
}

// Turbo Spacebar Logic
document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        if (e.target.tagName !== "INPUT") {
            e.preventDefault();
        }
        if (!e.repeat) {
            isTurboActive = true;
            if (!turboLocked && !isSpinning && autoSpinsLeft === 0) {
                btnSpin.click();
            }
        }
    }
});
document.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
        isTurboActive = false;
        turboLocked = false;
    }
});

// Admin Elements
const adminModal = document.getElementById('admin-modal');
const adminInput = document.getElementById('admin-input');
const adminOutput = document.getElementById('admin-output');
const btnCloseAdmin = document.getElementById('btn-close-admin');

// Configuration
const SYMBOL_HEIGHT = 130;
const EXTRA_SPIN_SYMBOLS = 20;

// Returns a random symbol
const getRandomSymbol = (isFreeSpin = false) => {
    const weights = SlotEngine.getWeights(isFreeSpin);
    let sum = weights.reduce((a, b) => a + b, 0);
    let rand = Math.random() * sum;
    for (let i = 0; i < symbolsList.length; i++) {
        if (rand < weights[i]) return symbolsList[i];
        rand -= weights[i];
    }
    return symbolsList[0];
};

// Initialize early grid
const initGrid = () => {
    currentGrid = [];
    for (let col = 0; col < 3; col++) {
        currentGrid[col] = [];
        const reelInner = reels[col];
        reelInner.innerHTML = '';
        for (let row = 0; row < 3; row++) {
            const sym = getRandomSymbol(false);
            currentGrid[col].push(sym);
            const div = document.createElement('div');
            div.className = 'symbol';
            div.textContent = sym.icon;
            reelInner.appendChild(div);
        }
    }
    updateUI();
};

const saveBalance = () => {
    localStorage.setItem('casinoBalance', balance);
};

const updateUI = () => {
    balanceEl.textContent = formatMoney(balance);
    betDisplayVal.textContent = formatMoney(currentBet);
    bonusCostEl.textContent = formatMoney(currentBet * 100);
};

// Admin Panel Logic (Alt + A)
document.addEventListener('keydown', (e) => {
    if (e.altKey && e.key.toLowerCase() === 'a') {
        adminModal.classList.toggle('hidden');
        if (!adminModal.classList.contains('hidden')) {
            adminInput.focus();
            adminInput.value = '';
            adminOutput.textContent = '';
        }
    }
});

btnCloseAdmin.addEventListener('click', () => adminModal.classList.add('hidden'));

adminInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        const code = adminInput.value.toUpperCase().trim();
        adminInput.value = '';

        switch (code) {
            case 'WIN_777': forcePattern = '777'; adminOutput.textContent = "> OK. Siguiente tiro forzado a 3x 7️⃣."; break;
            case 'WIN_DIAMANTE': forcePattern = 'DIAMANTE'; adminOutput.textContent = "> OK. Siguiente tiro forzado a 3x 💎."; break;
            case 'FREE_SPINS':
                freeSpins += 10;
                fsCount.textContent = freeSpins;
                fsDisplay.classList.remove('hidden');
                document.body.classList.add('free-spins-active');
                adminOutput.textContent = "> OK. 10 giros gratis añadidos.";
                break;
            case 'GIVE_MONEY':
                balance += 1000000;
                saveBalance();
                updateUI();
                adminOutput.textContent = "> OK. $1,000,000 añadidos al saldo.";
                break;
            default: adminOutput.textContent = "> ERROR: Comando no reconocido.";
        }
    }
});

// Bonus Buy Logic
btnBuyBonus.addEventListener('click', () => {
    if (isSpinning || freeSpins > 0) return;
    Sound.cash();
    const cost = currentBet * 100;

    if (balance >= cost) {
        // Only deduct cost. Spin algorithm will ignore currentBet.
        balance -= cost;
        SlotEngine.registerWager(cost);
        saveBalance();
        updateUI();

        isBonusBuyActive = true;
        forcePattern = '777';
        showMessage("¡PREPARANDO GIROS GRATIS!");
        btnSpin.click();
    } else {
        Sound.error();
        showMessage("¡FONDOS INSUFICIENTES PARA BONUS!");
        messageArea.classList.add('text-danger', 'shake');
        balanceEl.classList.add('text-danger', 'shake');
        setTimeout(() => {
            messageArea.classList.remove('text-danger', 'shake');
            balanceEl.classList.remove('text-danger', 'shake');
        }, 500);
    }
});

// Auto Spin Logic
btnAuto.addEventListener('click', () => {
    Sound.click();
    if (isSpinning && autoSpinsLeft === 0) return;

    if (autoSpinsLeft > 0) {
        autoSpinsLeft = 0;
        btnAuto.style.color = "white";
        btnAuto.style.textShadow = "none";
        btnAuto.textContent = "AUTO";
        showMessage("Autojuego detenido.");
    } else {
        autoSpinModal.classList.remove('hidden');
    }
});

document.querySelectorAll('.btn-auto-opt').forEach(btn => {
    btn.addEventListener('click', () => {
        Sound.click();
        autoSpinsLeft = parseInt(btn.dataset.spins);
        autoSpinModal.classList.add('hidden');

        btnAuto.style.color = "#0f0";
        btnAuto.style.textShadow = "0 0 5px #0f0";
        btnAuto.textContent = `🛑 ${autoSpinsLeft}`;

        showMessage(`¡Autojuego iniciado: ${autoSpinsLeft} giros!`);
        if (!isSpinning) btnSpin.click();
    });
});

let spinAudioInterval;

// Spin logic
btnSpin.addEventListener('click', () => {
    if (isSpinning) return;
    Sound.click();

    if (freeSpins > 0) {
        isCurrentSpinFree = true;
        freeSpins--;
        fsCount.textContent = freeSpins;
    } else {
        isCurrentSpinFree = false;

        fsDisplay.classList.add('hidden');
        document.body.classList.remove('free-spins-active');

        // Normal bet deduction
        if (!isBonusBuyActive) {
            if (balance < currentBet) {
                Sound.error();
                showMessage("¡FONDOS INSUFICIENTES!");
                messageArea.classList.add('text-danger', 'shake');
                balanceEl.classList.add('text-danger', 'shake');

                if (autoSpinsLeft > 0) {
                    autoSpinsLeft = 0;
                    btnAuto.style.color = "white";
                    btnAuto.style.textShadow = "none";
                    btnAuto.textContent = "AUTO";
                }

                setTimeout(() => {
                    messageArea.classList.remove('text-danger', 'shake');
                    balanceEl.classList.remove('text-danger', 'shake');
                }, 500);
                return;
            }
            balance -= currentBet;
            SlotEngine.registerWager(currentBet);
            saveBalance();
        }
    }

    isSpinning = true;
    winAmountEl.textContent = formatMoney(0);
    updateUI();
    showMessage(isCurrentSpinFree ? "¡Giro Gratis Activo!" : "¡Girando...!");
    toggleControls(false);
    clearWins();

    if (spinAudioInterval) clearInterval(spinAudioInterval);
    spinAudioInterval = setInterval(() => Sound.spinTick(), 100);

    const targetGrid = [];
    let completedReels = 0;

    for (let col = 0; col < 3; col++) {
        targetGrid[col] = [];
        const reelInner = reels[col];
        const currentSymbols = Array.from(reelInner.children).map(c => c.textContent);

        reelInner.innerHTML = '';
        reelInner.style.transition = 'none';
        reelInner.style.transform = 'translateY(0)';

        for (let row = 0; row < 3; row++) {
            let sym = getRandomSymbol(isCurrentSpinFree);

            if (forcePattern === '777' && row === 0) sym = { icon: '7️⃣', multiplier: 50 };
            else if (forcePattern === 'DIAMANTE' && row === 0) sym = { icon: '💎', multiplier: 20 };

            targetGrid[col].push(sym);
            const div = document.createElement('div');
            div.className = 'symbol blur';
            div.textContent = sym.icon;
            reelInner.appendChild(div);
        }

        for (let i = 0; i < EXTRA_SPIN_SYMBOLS; i++) {
            const sym = getRandomSymbol(isCurrentSpinFree);
            const div = document.createElement('div');
            div.className = 'symbol blur';
            div.textContent = sym.icon;
            reelInner.appendChild(div);
        }

        currentSymbols.forEach(s => {
            const div = document.createElement('div');
            div.className = 'symbol';
            div.textContent = s;
            reelInner.appendChild(div);
        });

        const startTranslateY = -(3 + EXTRA_SPIN_SYMBOLS) * SYMBOL_HEIGHT;
        reelInner.style.transform = `translateY(${startTranslateY}px)`;

        setTimeout(() => {
            const speedFactor = isTurboActive ? 0.2 : 1;
            const duration = (2 + (col * 0.5)) * speedFactor;
            reelInner.style.transition = `transform ${duration}s cubic-bezier(0.1, 0.8, 0.2, 1)`;
            reelInner.style.transform = `translateY(0px)`;

            setTimeout(() => {
                Sound.reelStop();
                Array.from(reelInner.children).forEach(c => c.classList.remove('blur'));

                completedReels++;
                if (completedReels === 3) {
                    if (spinAudioInterval) clearInterval(spinAudioInterval);
                    currentGrid = targetGrid;
                    resetReels();

                    forcePattern = null;
                    evaluateWin();
                }
            }, duration * 1000);
        }, 50);
    }
});

const resetReels = () => {
    for (let col = 0; col < 3; col++) {
        const reelInner = reels[col];
        reelInner.style.transition = 'none';
        reelInner.innerHTML = '';
        for (let row = 0; row < 3; row++) {
            const sym = currentGrid[col][row];
            const div = document.createElement('div');
            div.className = 'symbol';
            div.textContent = sym.icon;
            reelInner.appendChild(div);
        }
        reelInner.style.transform = 'translateY(0)';
    }
};

const clearWins = () => {
    document.querySelectorAll('.symbol').forEach(sym => sym.classList.remove('win'));
};

const evaluateWin = () => {
    const lines = [
        [{ c: 0, r: 0 }, { c: 1, r: 0 }, { c: 2, r: 0 }],
        [{ c: 0, r: 1 }, { c: 1, r: 1 }, { c: 2, r: 1 }],
        [{ c: 0, r: 2 }, { c: 1, r: 2 }, { c: 2, r: 2 }],
        [{ c: 0, r: 0 }, { c: 1, r: 1 }, { c: 2, r: 2 }],
        [{ c: 0, r: 2 }, { c: 1, r: 1 }, { c: 2, r: 0 }],
        [{ c: 0, r: 0 }, { c: 1, r: 2 }, { c: 2, r: 0 }]
    ];

    let totalWin = 0;
    const winningSymbols = new Set();

    lines.forEach((line) => {
        const sym1 = currentGrid[line[0].c][line[0].r];
        const sym2 = currentGrid[line[1].c][line[1].r];
        const sym3 = currentGrid[line[2].c][line[2].r];
        const icons = [sym1.icon, sym2.icon, sym3.icon];

        let winMultiplier = 0;
        let isWinningLine = false;

        if (isCurrentSpinFree) {
            const nonWild = icons.find(i => i !== '7️⃣');
            if (!nonWild) {
                isWinningLine = true;
                winMultiplier = 50 * 3;
            } else {
                const allMatch = icons.every(i => i === nonWild || i === '7️⃣');
                if (allMatch) {
                    isWinningLine = true;
                    const matchSym = symbolsList.find(s => s.icon === nonWild);
                    winMultiplier = matchSym.multiplier * 3;
                }
            }
        } else {
            if (sym1.icon === sym2.icon && sym2.icon === sym3.icon) {
                isWinningLine = true;
                if (sym1.icon === '7️⃣') {
                    winMultiplier = 5; // Guaranteed 5x flat out base for landing the 7s
                } else {
                    winMultiplier = sym1.multiplier;
                }
            }
        }

        if (isWinningLine) {
            const winAmount = currentBet * winMultiplier;
            totalWin += winAmount;
            line.forEach(pos => winningSymbols.add(`${pos.c}-${pos.r}`));
        }
    });

    let hasSevenOnReel0 = false;
    let hasSevenOnReel1 = false;
    let hasSevenOnReel2 = false;

    currentGrid[0].forEach(sym => { if (sym.icon === '7️⃣') hasSevenOnReel0 = true; });
    currentGrid[1].forEach(sym => { if (sym.icon === '7️⃣') hasSevenOnReel1 = true; });
    currentGrid[2].forEach(sym => { if (sym.icon === '7️⃣') hasSevenOnReel2 = true; });

    let triggeredFreeSpins = false;
    let isRetrigger = false;

    if (hasSevenOnReel0 && hasSevenOnReel1 && hasSevenOnReel2) {
        currentGrid.forEach((colArray, c) => {
            colArray.forEach((sym, r) => {
                if (sym.icon === '7️⃣') reels[c].children[r].classList.add('win');
            });
        });

        if (isCurrentSpinFree) {
            isRetrigger = true;
            freeSpins += 10; // Accrue mathematically
            fsCount.textContent = freeSpins;
            Sound.bonusTrigger();
        } else {
            triggeredFreeSpins = true;
        }
    }

    if (isBonusBuyActive) {
        totalWin = 0; // Suppress base win if bought to prevent double payout cheating
        isBonusBuyActive = false;
    }

    const isBigWin = totalWin >= currentBet * 10;

    if (!isCurrentSpinFree && totalWin > 0) {
        SlotEngine.registerWin(totalWin, isBigWin, false);
    }

    if (isCurrentSpinFree && totalWin > 0) {
        accumulatedBonus += totalWin;
    }

    if (totalWin > 0) {
        winningSymbols.forEach(posStr => {
            const [c, r] = posStr.split('-');
            reels[c].children[parseInt(r)].classList.add('win');
        });
    }

    isSpinning = false;
    toggleControls(true);

    // --- CASCADING MODALS AND ORCHESTRATION ---

    // 1. INTRO BONUS FLOW
    if (triggeredFreeSpins) {
        Sound.bonusTrigger();

        setTimeout(() => {
            const introModal = document.getElementById('bonus-intro-modal');
            introModal.classList.remove('hidden');
            turboLocked = true; // absolute lock

            const startBonus = (e) => {
                if (e.type === 'keydown' && e.code === 'Space' && e.repeat) return; // Prevent immediate space skip
                window.removeEventListener('keydown', startBonus);
                introModal.removeEventListener('click', startBonus);

                introModal.classList.add('hidden');

                freeSpins += 10;
                fsCount.textContent = freeSpins;
                fsDisplay.classList.remove('hidden');
                document.body.classList.add('free-spins-active');

                accumulatedBonus = 0;
                bonusAccumValEl.textContent = formatMoney(accumulatedBonus);

                Sound.playMusic();

                // Active trigger spin auto propagation
                setTimeout(() => {
                    turboLocked = false;
                    btnSpin.click();
                }, 1000);
            };

            setTimeout(() => {
                window.addEventListener('keydown', startBonus);
                introModal.addEventListener('click', startBonus);
            }, 500);

        }, 1500);
        return; // HALT event cascade
    }

    // 2. END BONUS FLOW
    if (freeSpins === 0 && !triggeredFreeSpins && document.body.classList.contains('free-spins-active')) {
        Sound.stopMusic();

        setTimeout(() => {
            const outroModal = document.getElementById('bonus-outro-modal');
            const outroWinEl = document.getElementById('outro-win-amount');

            outroWinEl.textContent = formatMoney(0);
            outroWinEl.style.transform = 'scale(1)';
            outroModal.classList.remove('hidden');
            turboLocked = true;

            animateValue(outroWinEl, 0, accumulatedBonus, 2500, formatMoney, () => {
                const finishBonus = (e) => {
                    if (e.type === 'keydown' && e.code === 'Space' && e.repeat) return;
                    window.removeEventListener('keydown', finishBonus);
                    outroModal.removeEventListener('click', finishBonus);

                    outroModal.classList.add('hidden');

                    if (accumulatedBonus > 0) {
                        balance += accumulatedBonus;
                        SlotEngine.registerWin(accumulatedBonus, true, true);
                        saveBalance();
                        animateValue(winAmountEl, 0, accumulatedBonus, 1000, formatMoney, () => {
                            accumulatedBonus = 0;
                            updateUI();
                        });
                    } else {
                        SlotEngine.registerWin(0, false, true);
                    }

                    turboLocked = false;

                    if (autoSpinsLeft > 0) {
                        setTimeout(() => btnSpin.click(), 1000);
                    }
                };

                setTimeout(() => {
                    window.addEventListener('keydown', finishBonus);
                    outroModal.addEventListener('click', finishBonus);
                }, 500);
            });

        }, 1500);
        return;
    }

    // 3. MID-BONUS WIN (Animate Accumulator)
    if (isCurrentSpinFree && totalWin > 0) {
        turboLocked = true;
        if (isRetrigger) showMessage("¡RETRIGGER +10 GIROS EXTRA!");

        const startVal = accumulatedBonus - totalWin;
        animateValue(bonusAccumValEl, startVal, accumulatedBonus, 1500, formatMoney, () => {
            turboLocked = false;
            // NEXT SPIN TRIGGER
            if (freeSpins > 0) setTimeout(() => btnSpin.click(), isTurboActive ? 200 : 1000);
        });
        return;
    }

    // 4. STANDARD BIG WIN (Animate Win Amount)
    if (totalWin > 0 && !isCurrentSpinFree) {
        if (isBigWin) {
            turboLocked = true;
            Sound.bigWin();
            animateValue(winAmountEl, 0, totalWin, 2500, formatMoney, () => {
                balance += totalWin;
                saveBalance();
                updateUI();
                turboLocked = false;
                if (autoSpinsLeft > 0 || isTurboActive) setTimeout(() => btnSpin.click(), 1000);
            });
            return;
        } else {
            // Normal Win
            balance += totalWin;
            saveBalance();
            winAmountEl.textContent = formatMoney(totalWin);
            Sound.win();
            updateUI();
        }
    } else if (isRetrigger) {
        showMessage("¡RETRIGGER +10 GIROS EXTRA!");
    } else if (totalWin === 0 && !isCurrentSpinFree) {
        showMessage("¡Sigue intentando!");
    }

    // --- NORMAL AUTO CONTINUATION FOR LOSSES ---
    let delayBeforeNextSpin = isTurboActive ? 200 : 1500;

    if (freeSpins > 0) {
        setTimeout(() => btnSpin.click(), delayBeforeNextSpin);
    } else if (autoSpinsLeft > 0) {
        autoSpinsLeft--;
        if (autoSpinsLeft > 0) {
            btnAuto.textContent = `🛑 ${autoSpinsLeft}`;
            setTimeout(() => btnSpin.click(), delayBeforeNextSpin);
        } else {
            btnAuto.style.color = "white";
            btnAuto.style.textShadow = "none";
            btnAuto.textContent = "AUTO";
            showMessage("Autojuego finalizado.");
        }
    } else if (isTurboActive && !turboLocked) {
        setTimeout(() => {
            if (isTurboActive && !turboLocked) btnSpin.click();
        }, delayBeforeNextSpin);
    }
};

// Bet controls updates (Using Arrays)
btnBetUp.addEventListener('click', () => {
    Sound.click();
    if (isSpinning || autoSpinsLeft > 0 || freeSpins > 0) return;
    if (currentBetIndex < betValues.length - 1) {
        // Prevent betting more than balance
        if (betValues[currentBetIndex + 1] <= balance || balance === 0) {
            currentBetIndex++;
            currentBet = betValues[currentBetIndex];
            updateUI();
        }
    }
});

btnBetDown.addEventListener('click', () => {
    Sound.click();
    if (isSpinning || autoSpinsLeft > 0 || freeSpins > 0) return;
    if (currentBetIndex > 0) {
        currentBetIndex--;
        currentBet = betValues[currentBetIndex];
        updateUI();
    }
});

btnBetMax.addEventListener('click', () => {
    Sound.click();
    if (isSpinning || autoSpinsLeft > 0 || freeSpins > 0) return;

    let maxIdx = 0;
    for (let i = 0; i < betValues.length; i++) {
        if (betValues[i] <= balance) {
            maxIdx = i;
        } else {
            break;
        }
    }

    if (balance > betValues[betValues.length - 1]) maxIdx = betValues.length - 1;
    if (maxIdx === 0 && balance < betValues[0]) maxIdx = 0;

    currentBetIndex = maxIdx;
    currentBet = betValues[currentBetIndex];
    updateUI();
});

const toggleControls = (enabled) => {
    btnSpin.disabled = !enabled;
    btnBetUp.disabled = !enabled;
    btnBetDown.disabled = !enabled;
    btnBetMax.disabled = !enabled;
    btnBuyBonus.disabled = !enabled;

    if (autoSpinsLeft > 0) {
        btnSpin.disabled = true;
        btnBuyBonus.disabled = true;
        btnBetUp.disabled = true;
        btnBetDown.disabled = true;
        btnBetMax.disabled = true;
    }
};

const showMessage = (msg) => {
    messageArea.textContent = msg;
};

// Initialize
initGrid();
