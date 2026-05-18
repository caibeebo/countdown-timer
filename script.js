(function () {
    // --- DOM elements ---
    const timeDisplay = document.getElementById('timeDisplay');
    const statusLabel = document.getElementById('statusLabel');
    const progressRing = document.getElementById('progressRing');
    const startBtn = document.getElementById('startBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    const resetBtn = document.getElementById('resetBtn');
    const setCustomBtn = document.getElementById('setCustomBtn');
    const hoursInput = document.getElementById('hoursInput');
    const minutesInput = document.getElementById('minutesInput');
    const secondsInput = document.getElementById('secondsInput');
    const presetBtns = document.querySelectorAll('.preset-btn');
    const ringWrapper = document.querySelector('.timer-ring-wrapper');

    const CIRCUMFERENCE = 2 * Math.PI * 90; // ≈ 565.486

    // --- State ---
    let totalSeconds = 0;
    let remainingSeconds = 0;
    let state = 'idle'; // idle | running | paused | finished
    let endTime = null;
    let rafId = null;

    // --- Audio ---
    let audioCtx = null;

    function beep(freq, duration, delay) {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const startTime = audioCtx.currentTime + delay;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.3, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(startTime);
        osc.stop(startTime + duration);
    }

    function playAlarm() {
        for (let i = 0; i < 6; i++) {
            beep(880, 0.15, i * 0.25);
            beep(660, 0.15, i * 0.25 + 0.12);
        }
    }

    function playStartSound() {
        beep(660, 0.08, 0);
        setTimeout(() => beep(880, 0.08, 0), 80);
    }

    // --- Helpers ---
    function formatTime(sec) {
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        const s = sec % 60;
        return [h, m, s].map(v => String(v).padStart(2, '0')).join(':');
    }

    function setRingProgress(fraction) {
        progressRing.style.strokeDashoffset = CIRCUMFERENCE * (1 - fraction);
    }

    function setUIForState() {
        statusLabel.className = 'status-label';
        progressRing.classList.remove('finished');
        ringWrapper.classList.remove('finished');

        switch (state) {
            case 'idle':
                statusLabel.textContent = '就绪';
                startBtn.textContent = '开始';
                startBtn.disabled = remainingSeconds <= 0;
                pauseBtn.disabled = true;
                resetBtn.disabled = false;
                setInputsEnabled(true);
                presetBtns.forEach(b => b.disabled = false);
                break;
            case 'running':
                statusLabel.textContent = '运行中';
                statusLabel.classList.add('running');
                startBtn.textContent = '开始';
                startBtn.disabled = true;
                pauseBtn.disabled = false;
                resetBtn.disabled = false;
                setInputsEnabled(false);
                presetBtns.forEach(b => b.disabled = true);
                break;
            case 'paused':
                statusLabel.textContent = '已暂停';
                statusLabel.classList.add('paused');
                startBtn.textContent = '继续';
                startBtn.disabled = false;
                pauseBtn.disabled = true;
                resetBtn.disabled = false;
                setInputsEnabled(false);
                presetBtns.forEach(b => b.disabled = true);
                break;
            case 'finished':
                statusLabel.textContent = '时间到';
                statusLabel.classList.add('finished');
                progressRing.classList.add('finished');
                ringWrapper.classList.add('finished');
                startBtn.textContent = '开始';
                startBtn.disabled = true;
                pauseBtn.disabled = true;
                resetBtn.disabled = false;
                setInputsEnabled(false);
                presetBtns.forEach(b => b.disabled = true);
                break;
        }

        updatePresetActive();
    }

    function setInputsEnabled(enabled) {
        hoursInput.disabled = !enabled;
        minutesInput.disabled = !enabled;
        secondsInput.disabled = !enabled;
        setCustomBtn.disabled = !enabled;
        if (enabled) {
            hoursInput.style.opacity = '1';
            minutesInput.style.opacity = '1';
            secondsInput.style.opacity = '1';
        } else {
            hoursInput.style.opacity = '0.4';
            minutesInput.style.opacity = '0.4';
            secondsInput.style.opacity = '0.4';
        }
    }

    function updatePresetActive() {
        presetBtns.forEach(btn => {
            const sec = parseInt(btn.dataset.seconds);
            btn.classList.toggle('active', totalSeconds === sec && remainingSeconds === totalSeconds && state === 'idle');
        });
    }

    function syncInputsFromSeconds(sec) {
        hoursInput.value = Math.floor(sec / 3600);
        minutesInput.value = Math.floor((sec % 3600) / 60);
        secondsInput.value = sec % 60;
    }

    function readCustomSeconds() {
        const h = parseInt(hoursInput.value) || 0;
        const m = parseInt(minutesInput.value) || 0;
        const s = parseInt(secondsInput.value) || 0;
        return Math.max(0, Math.min(359999, h * 3600 + m * 60 + s));
    }

    // --- Core timer ---
    function tick() {
        const now = Date.now();
        const newRemaining = Math.max(0, Math.ceil((endTime - now) / 1000));

        if (newRemaining !== remainingSeconds) {
            remainingSeconds = newRemaining;
            timeDisplay.textContent = formatTime(remainingSeconds);
            setRingProgress(totalSeconds > 0 ? remainingSeconds / totalSeconds : 0);
        }

        if (remainingSeconds <= 0) {
            finish();
            return;
        }

        rafId = requestAnimationFrame(tick);
    }

    function start() {
        if (remainingSeconds <= 0 || state === 'running') return;

        if (state === 'paused') {
            endTime = Date.now() + remainingSeconds * 1000;
        } else {
            totalSeconds = remainingSeconds;
            endTime = Date.now() + remainingSeconds * 1000;
        }

        state = 'running';
        setUIForState();
        playStartSound();
        rafId = requestAnimationFrame(tick);
    }

    function pause() {
        if (state !== 'running') return;
        cancelAnimationFrame(rafId);
        state = 'paused';
        // remainingSeconds stays at its current value (already set by last tick)
        setUIForState();
    }

    function finish() {
        cancelAnimationFrame(rafId);
        state = 'finished';
        remainingSeconds = 0;
        timeDisplay.textContent = formatTime(0);
        setRingProgress(0);
        setUIForState();
        playAlarm();
    }

    function reset() {
        cancelAnimationFrame(rafId);
        state = 'idle';
        remainingSeconds = totalSeconds;
        timeDisplay.textContent = formatTime(remainingSeconds);
        setRingProgress(1);
        setUIForState();
    }

    function setTime(seconds) {
        if (state === 'running') return;
        seconds = Math.max(0, Math.min(359999, seconds));
        totalSeconds = seconds;
        remainingSeconds = seconds;
        timeDisplay.textContent = formatTime(seconds);
        setRingProgress(seconds > 0 ? 1 : 0);
        syncInputsFromSeconds(seconds);
        setUIForState();
    }

    // --- Event listeners ---
    startBtn.addEventListener('click', () => {
        if (state === 'paused') {
            start();
        } else {
            if (remainingSeconds <= 0) {
                const custom = readCustomSeconds();
                if (custom > 0) {
                    setTime(custom);
                } else {
                    return;
                }
            }
            start();
        }
    });

    pauseBtn.addEventListener('click', pause);
    resetBtn.addEventListener('click', reset);

    presetBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (state === 'running') return;
            const sec = parseInt(btn.dataset.seconds);
            setTime(sec);
        });
    });

    setCustomBtn.addEventListener('click', () => {
        if (state === 'running') return;
        const sec = readCustomSeconds();
        if (sec > 0) {
            setTime(sec);
        }
    });

    // Update time display as user types in custom inputs
    [hoursInput, minutesInput, secondsInput].forEach(input => {
        input.addEventListener('input', () => {
            if (state === 'running') return;
            state = 'idle';
            const sec = readCustomSeconds();
            totalSeconds = sec;
            remainingSeconds = sec;
            timeDisplay.textContent = formatTime(sec);
            setRingProgress(sec > 0 ? 1 : 0);
            setUIForState();
        });
    });

    // --- Keyboard shortcuts ---
    document.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT') return; // ignore when typing in inputs
        if (e.code === 'Space') {
            e.preventDefault();
            if (state === 'running') pause();
            else start();
        } else if (e.code === 'KeyR') {
            e.preventDefault();
            reset();
        }
    });

    // --- Init ---
    setRingProgress(0);
    setUIForState();
})();
