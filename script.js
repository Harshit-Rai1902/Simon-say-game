// Web Audio API Synthesis
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

// Background Drone (Music)
let droneNode = null;
let musicEnabled = true;

function toggleMusic() {
    musicEnabled = !musicEnabled;
    const btn = document.getElementById('btn-music');
    if (musicEnabled) {
        btn.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" class="music-on" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>`;
        if (isPlaying) startDrone();
    } else {
        btn.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" class="music-off" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="1" y1="1" x2="23" y2="23"></line><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>`;
        stopDrone();
    }
}

function startDrone() {
    if(!musicEnabled || droneNode) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    droneNode = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    droneNode.type = 'sine';
    droneNode.frequency.value = 55; // Low bass drone
    
    gainNode.gain.value = 0.1;
    
    droneNode.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    droneNode.start();
}

function stopDrone() {
    if(droneNode) {
        droneNode.stop();
        droneNode.disconnect();
        droneNode = null;
    }
}

function playTone(frequency, type = 'sine', duration = 0.3) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.type = type;
    oscillator.frequency.value = frequency;

    // Envelope
    gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.5, audioCtx.currentTime + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.start();
    oscillator.stop(audioCtx.currentTime + duration);
}

// Game State
let sequence = [];
let playerSequence = [];
let level = 0;
let score = 0;
let highScore = localStorage.getItem('simonHighScore') || 0;
let isPlaying = false;
let isPlayerTurn = false;

// Advanced State
let lives = 3;
let combo = 1;
let maxCombo = 1;
let reactionTimes = [];
let lastInputTime = 0;

// Settings
let strictMode = false;
let timerMode = false;
let focusMode = true;
let speedMode = 'normal';

// Timer logic
let timerRaf;
let timerStart = 0;
let timeAvailable = 0; // ms

// DOM Elements
const buttons = document.querySelectorAll('.simon-btn');
const startBtn = document.getElementById('btn-start');
const levelDisplay = document.getElementById('level-display');
const scoreDisplay = document.getElementById('score-display');
const comboDisplay = document.getElementById('combo-display');
const livesDisplay = document.getElementById('lives-display');
const highScoreDisplay = document.getElementById('high-score-display');
const centerDisplay = document.getElementById('center-display');
const gameBoard = document.getElementById('game-board');

const gameOverModal = document.getElementById('game-over-modal');
const finalScoreDisplay = document.getElementById('final-score');
const finalLevelDisplay = document.getElementById('final-level');
const finalAccuracyDisplay = document.getElementById('final-accuracy');
const finalReactionDisplay = document.getElementById('final-reaction');
const retryBtn = document.getElementById('btn-retry');
const shareBtn = document.getElementById('btn-share');

const settingsBtn = document.getElementById('btn-settings');
const musicBtn = document.getElementById('btn-music');
const settingsModal = document.getElementById('settings-modal');
const closeSettingsBtn = document.getElementById('btn-close-settings');

const strictModeToggle = document.getElementById('strict-mode-toggle');
const timerModeToggle = document.getElementById('timer-mode-toggle');
const focusModeToggle = document.getElementById('focus-mode-toggle');
const difficultySelect = document.getElementById('difficulty-select');

// Timer HUD
const timerWrapper = document.getElementById('timer-wrapper');
const timerBar = document.getElementById('timer-bar');

const colors = ['green', 'red', 'yellow', 'blue'];
const speedMap = {
    easy: { flash: 600, gap: 300, baseTimer: 8000 },
    normal: { flash: 400, gap: 200, baseTimer: 5000 },
    hard: { flash: 200, gap: 100, baseTimer: 3000 }
};

// Initialize
highScoreDisplay.textContent = highScore.toString().padStart(4, '0');
loadSettings();
resetUI();

function loadSettings() {
    if(localStorage.getItem('simonStrict') !== null) strictModeToggle.checked = localStorage.getItem('simonStrict') === 'true';
    if(localStorage.getItem('simonTimer') !== null) timerModeToggle.checked = localStorage.getItem('simonTimer') === 'true';
    if(localStorage.getItem('simonFocus') !== null) focusModeToggle.checked = localStorage.getItem('simonFocus') === 'true';
    if(localStorage.getItem('simonSpeed') !== null) difficultySelect.value = localStorage.getItem('simonSpeed');
    
    strictMode = strictModeToggle.checked;
    timerMode = timerModeToggle.checked;
    focusMode = focusModeToggle.checked;
    speedMode = difficultySelect.value;
}

function saveSettings() {
    strictMode = strictModeToggle.checked;
    timerMode = timerModeToggle.checked;
    focusMode = focusModeToggle.checked;
    speedMode = difficultySelect.value;
    
    localStorage.setItem('simonStrict', strictMode);
    localStorage.setItem('simonTimer', timerMode);
    localStorage.setItem('simonFocus', focusMode);
    localStorage.setItem('simonSpeed', speedMode);
}

function resetUI() {
    centerDisplay.classList.add('display-state-start');
    centerDisplay.classList.remove('display-state-playing');
    document.body.classList.remove('focus-active');
    timerWrapper.classList.add('hidden');
    stopTimer();
}

function updateLives() {
    livesDisplay.innerHTML = '';
    for(let i=0; i<3; i++) {
        const heart = document.createElement('span');
        heart.textContent = '❤️';
        heart.className = 'life ' + (i < lives ? 'active' : '');
        livesDisplay.appendChild(heart);
    }
}

async function flashButton(color) {
    const btn = document.querySelector(`.simon-btn.${color}`);
    const freq = parseFloat(btn.dataset.sound);
    playTone(freq, 'sine', speedMap[speedMode].flash / 1000);
    
    btn.classList.add('active');
    // Vibration if available
    if(navigator.vibrate) navigator.vibrate(50);
    
    await new Promise(resolve => setTimeout(resolve, speedMap[speedMode].flash));
    btn.classList.remove('active');
}

async function playSequence() {
    isPlayerTurn = false;
    stopTimer();
    
    if(focusMode) {
        document.body.classList.add('focus-active');
    }
    
    centerDisplay.style.opacity = '0.5';
    await new Promise(resolve => setTimeout(resolve, 800));
    
    for (let i = 0; i < sequence.length; i++) {
        if(!isPlaying) return;
        await flashButton(sequence[i]);
        await new Promise(resolve => setTimeout(resolve, speedMap[speedMode].gap));
    }
    
    centerDisplay.style.opacity = '1';
    if(focusMode) {
        document.body.classList.remove('focus-active');
    }
    
    isPlayerTurn = true;
    lastInputTime = performance.now();
    
    if(timerMode) {
        startTimer();
    }
}

function startTimer() {
    timerWrapper.classList.remove('hidden');
    // time decays slower on early levels, faster on later
    timeAvailable = Math.max(speedMap[speedMode].baseTimer - (level * 200), 1500); 
    timerStart = performance.now();
    
    function tick() {
        if(!isPlayerTurn || !isPlaying) return;
        const elapsed = performance.now() - timerStart;
        const progress = Math.max(1 - (elapsed / timeAvailable), 0);
        
        timerBar.style.width = `${progress * 100}%`;
        
        if(progress < 0.25) {
            timerBar.classList.add('warning');
        } else {
            timerBar.classList.remove('warning');
        }
        
        if(progress === 0) {
            // Time Out
            handleMistake(true);
        } else {
            timerRaf = requestAnimationFrame(tick);
        }
    }
    timerRaf = requestAnimationFrame(tick);
}

function stopTimer() {
    cancelAnimationFrame(timerRaf);
    timerBar.style.width = '100%';
    timerBar.classList.remove('warning');
}

function resetTimer() {
    stopTimer();
    startTimer();
}

function nextLevel() {
    level++;
    playerSequence = [];
    levelDisplay.textContent = level;
    
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    sequence.push(randomColor);
    
    playSequence();
}

function startGame() {
    saveSettings();
    if(audioCtx.state === 'suspended') audioCtx.resume();
    
    sequence = [];
    playerSequence = [];
    reactionTimes = [];
    level = 0;
    score = 0;
    lives = strictMode ? 1 : 3;
    combo = 1;
    maxCombo = 1;
    isPlaying = true;
    
    updateLives();
    comboDisplay.textContent = `x${combo}`;
    if (!timerMode) timerWrapper.classList.add('hidden');
    
    centerDisplay.classList.remove('display-state-start');
    centerDisplay.classList.add('display-state-playing');
    levelDisplay.textContent = '1';
    scoreDisplay.textContent = '0000';
    
    startDrone();
    nextLevel();
}

function handleMistake(isTimeout = false) {
    if(!isPlaying) return;
    
    playTone(150, 'sawtooth', 0.8);
    if(navigator.vibrate) navigator.vibrate([100, 50, 100]);
    
    gameBoard.classList.add('shake');
    setTimeout(() => gameBoard.classList.remove('shake'), 400);
    
    lives--;
    updateLives();
    combo = 1;
    comboDisplay.textContent = `x${combo}`;
    
    stopTimer();
    isPlayerTurn = false;
    
    if (lives <= 0) {
        gameOver();
    } else {
        // Retry current sequence
        playerSequence = [];
        setTimeout(playSequence, 1000);
    }
}

function gameOver() {
    playTone(100, 'sawtooth', 1.5);
    isPlaying = false;
    isPlayerTurn = false;
    stopDrone();
    stopTimer();
    
    if (score > highScore) {
        highScore = score;
        localStorage.setItem('simonHighScore', highScore);
        highScoreDisplay.textContent = highScore.toString().padStart(4, '0');
    }
    
    // Analytics
    const accuracy = sequence.length > 0 ? ((level - 1) / (level - 1 + (strictMode?0:(3-lives)))) * 100 : 0;
    const avgReaction = reactionTimes.length > 0 ? reactionTimes.reduce((a,b)=>a+b,0) / reactionTimes.length : 0;
    
    finalScoreDisplay.textContent = score.toString().padStart(4, '0');
    finalLevelDisplay.textContent = level;
    finalAccuracyDisplay.textContent = (isNaN(accuracy) ? 0 : accuracy.toFixed(0)) + '%';
    finalReactionDisplay.textContent = (isNaN(avgReaction) ? 0 : avgReaction.toFixed(0)) + 'ms';
    
    document.getElementById('game-over-title').textContent = accuracy >= 90 ? "EXCELLENT" : "DEFEAT";
    
    gameOverModal.classList.remove('hidden');
    resetUI();
}

function handleInputStart(btn) {
    if(!isPlaying || !isPlayerTurn) return;
    
    btn.classList.add('active');
    const freq = parseFloat(btn.dataset.sound);
    playTone(freq, 'sine', 0.15);
}

function handleInputEnd(btn) {
    if(!isPlaying || !isPlayerTurn) {
        btn.classList.remove('active');
        return;
    }
    btn.classList.remove('active');
    
    // Record analytics
    const now = performance.now();
    reactionTimes.push(now - lastInputTime);
    lastInputTime = now;
    
    const color = btn.dataset.color;
    playerSequence.push(color);
    
    const currIndex = playerSequence.length - 1;
    
    if (playerSequence[currIndex] !== sequence[currIndex]) {
        // Wrong
        handleMistake();
    } else {
        // Right
        if(timerMode) resetTimer();
        
        // Add score
        let points = 10 * combo;
        if(speedMode === 'hard') points *= 1.5;
        if(strictMode) points *= 1.5;
        if(timerMode) points *= 1.2;
        
        score += Math.floor(points);
        scoreDisplay.textContent = score.toString().padStart(4, '0');
        
        if (playerSequence.length === sequence.length) {
            // Sequence complete
            isPlayerTurn = false;
            combo++;
            if(combo > maxCombo) maxCombo = combo;
            comboDisplay.textContent = `x${combo}`;
            
            // Success Chime
            setTimeout(() => playTone(880, 'sine', 0.2), 300);
            stopTimer();
            setTimeout(nextLevel, 800);
        }
    }
}

// Event Listeners
buttons.forEach(btn => {
    btn.addEventListener('mousedown', (e) => { if(e.button === 0) handleInputStart(btn); });
    btn.addEventListener('mouseup', () => handleInputEnd(btn));
    btn.addEventListener('mouseleave', () => { if(btn.classList.contains('active')) handleInputEnd(btn); });
    
    btn.addEventListener('touchstart', (e) => { e.preventDefault(); handleInputStart(btn); });
    btn.addEventListener('touchend', (e) => { e.preventDefault(); handleInputEnd(btn); });
});

startBtn.addEventListener('click', startGame);

retryBtn.addEventListener('click', () => {
    gameOverModal.classList.add('hidden');
    startGame();
});

shareBtn.addEventListener('click', () => {
    const text = `I reached Level ${level} in Simon The Pulse with ${score} points! (Speed: ${speedMode.toUpperCase()}) #SimonThePulse`;
    navigator.clipboard.writeText(text).then(() => {
        const toast = document.getElementById('toast');
        toast.classList.remove('hidden');
        setTimeout(() => toast.classList.add('hidden'), 3000);
    });
});

settingsBtn.addEventListener('click', () => {
    if(!isPlaying) {
        settingsModal.classList.remove('hidden');
    }
});

closeSettingsBtn.addEventListener('click', () => {
    saveSettings();
    settingsModal.classList.add('hidden');
});

musicBtn.addEventListener('click', toggleMusic);

// Keyboard controls
document.addEventListener('keydown', (e) => {
    if(!isPlaying || !isPlayerTurn || e.repeat) return;
    
    let colorBtn = null;
    switch(e.key.toLowerCase()) {
        case 'q': case '1': colorBtn = document.querySelector('.simon-btn.green'); break;
        case 'w': case '2': colorBtn = document.querySelector('.simon-btn.red'); break;
        case 'a': case '3': colorBtn = document.querySelector('.simon-btn.yellow'); break;
        case 's': case '4': colorBtn = document.querySelector('.simon-btn.blue'); break;
    }
    
    if(colorBtn) handleInputStart(colorBtn);
});

document.addEventListener('keyup', (e) => {
    if(!isPlaying || !isPlayerTurn) return;
    
    let colorBtn = null;
    switch(e.key.toLowerCase()) {
        case 'q': case '1': colorBtn = document.querySelector('.simon-btn.green'); break;
        case 'w': case '2': colorBtn = document.querySelector('.simon-btn.red'); break;
        case 'a': case '3': colorBtn = document.querySelector('.simon-btn.yellow'); break;
        case 's': case '4': colorBtn = document.querySelector('.simon-btn.blue'); break;
    }
    if(colorBtn && colorBtn.classList.contains('active')) handleInputEnd(colorBtn);
});
