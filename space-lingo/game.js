// game.js

// DOM要素の取得
const screens = {
    title: document.getElementById('title-screen'),
    result: document.getElementById('result-screen'),
    permission: document.getElementById('permission-modal')
};

const hud = document.getElementById('hud');
const wordsContainer = document.getElementById('words-container');
const effectsContainer = document.getElementById('effects-container');
const playerCursor = document.getElementById('player-cursor');

const ui = {
    score: document.getElementById('score-value'),
    time: document.getElementById('time-value'),
    target: document.getElementById('target-word'),
    combo: document.getElementById('combo-value'),
    comboBox: document.getElementById('combo-display'),
    feedback: document.getElementById('feedback-display'),
    resultScore: document.getElementById('result-score'),
    resultCombo: document.getElementById('result-combo')
};

// ゲーム状態
let state = {
    isPlaying: false,
    score: 0,
    combo: 0,
    maxCombo: 0,
    time: 60,
    targetWord: null,
    language: 'en',
    level: 'easy',
    wordsOnScreen: [] // { el, id, isTarget, x, y, vx, vy }
};

let wordManager = null;
let gameLoopId = null;
let timerId = null;
let lastTime = 0;

// カーソル座標（中心が0,0）
let cursor = {
    x: window.innerWidth / 2,
    y: window.innerHeight / 2
};

// UI設定
document.querySelectorAll('#lang-select .glass-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('#lang-select .glass-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        state.language = e.target.dataset.val;
    });
});

document.querySelectorAll('#level-select .glass-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('#level-select .glass-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        state.level = e.target.dataset.val;
    });
});

document.getElementById('start-btn').addEventListener('click', () => {
    requestDevicePermissionAndStart();
});

document.getElementById('retry-btn').addEventListener('click', () => {
    screens.result.classList.add('hidden');
    screens.title.classList.remove('hidden');
});

// ジャイロ許可（iOS 13+対応）
function requestDevicePermissionAndStart() {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission()
            .then(permissionState => {
                if (permissionState === 'granted') {
                    window.addEventListener('deviceorientation', handleOrientation);
                    startGame();
                } else {
                    alert('ジャイロセンサーへのアクセスが拒否されました。タッチ/マウスで操作してください。');
                    startGame();
                }
            })
            .catch(console.error);
    } else {
        // iOS 13未満やAndroid、PC
        window.addEventListener('deviceorientation', handleOrientation);
        startGame();
    }
}

// ゲーム開始
function startGame() {
    screens.title.classList.add('hidden');
    screens.permission.classList.add('hidden');
    screens.result.classList.add('hidden');
    hud.classList.remove('hidden');
    
    // 初期化
    wordManager = new WordManager(state.language, state.level);
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.time = state.level === 'easy' ? 60 : (state.level === 'normal' ? 45 : 30);
    state.isPlaying = true;
    
    // 画面のクリア
    wordsContainer.innerHTML = '';
    state.wordsOnScreen = [];
    
    updateHUD();
    setNewTarget();
    
    // タイマー開始
    timerId = setInterval(() => {
        state.time--;
        ui.time.innerText = state.time;
        if (state.time <= 0) {
            endGame();
        }
    }, 1000);
    
    // ループ開始
    lastTime = performance.now();
    gameLoopId = requestAnimationFrame(gameLoop);
    
    // PC用フォールバック（マウス）
    window.addEventListener('mousemove', handleMouseMove);
}

// ゲーム終了
function endGame() {
    state.isPlaying = false;
    clearInterval(timerId);
    cancelAnimationFrame(gameLoopId);
    
    window.removeEventListener('deviceorientation', handleOrientation);
    window.removeEventListener('mousemove', handleMouseMove);
    
    hud.classList.add('hidden');
    screens.result.classList.remove('hidden');
    ui.resultScore.innerText = state.score;
    ui.resultCombo.innerText = state.maxCombo;
    
    wordsContainer.innerHTML = '';
}

// ジャイロ操作
function handleOrientation(event) {
    if (!state.isPlaying) return;
    let gamma = event.gamma; // 左から右 -90 から 90
    let beta = event.beta;   // 前から後 -180 から 180

    if (gamma == null || beta == null) return;

    // カーソルの速度計算
    const sensitivity = 5;
    cursor.x += gamma * sensitivity * 0.1;
    cursor.y += (beta - 45) * sensitivity * 0.1; // 45度くらい傾けた状態をデフォルトとする

    // 画面外に出ないようにクランプ
    cursor.x = Math.max(0, Math.min(window.innerWidth, cursor.x));
    cursor.y = Math.max(0, Math.min(window.innerHeight, cursor.y));
}

function handleMouseMove(e) {
    if (!state.isPlaying) return;
    cursor.x = e.clientX;
    cursor.y = e.clientY;
}

// メインゲームループ
function gameLoop(currentTime) {
    if (!state.isPlaying) return;
    const dt = (currentTime - lastTime) / 1000;
    lastTime = currentTime;

    // カーソル位置の更新
    playerCursor.style.left = cursor.x + 'px';
    playerCursor.style.top = cursor.y + 'px';

    // 単語の移動
    for (let i = state.wordsOnScreen.length - 1; i >= 0; i--) {
        let w = state.wordsOnScreen[i];
        w.x += w.vx * dt;
        w.y += w.vy * dt;

        // 壁でバウンド
        if (w.x < 0 || w.x > window.innerWidth) w.vx *= -1;
        if (w.y < 0 || w.y > window.innerHeight) w.vy *= -1;

        w.x = Math.max(0, Math.min(window.innerWidth, w.x));
        w.y = Math.max(0, Math.min(window.innerHeight, w.y));

        w.el.style.transform = `translate(-50%, -50%) translate(${w.x}px, ${w.y}px)`;
    }

    // 単語の補充（画面に最大3〜5個）
    const maxWords = state.level === 'hard' ? 6 : (state.level === 'normal' ? 5 : 4);
    if (state.wordsOnScreen.length < maxWords) {
        spawnWord();
    }

    gameLoopId = requestAnimationFrame(gameLoop);
}

// 単語の生成
function spawnWord() {
    let wordData;
    let isTarget = false;
    
    // ターゲット単語が画面に無い場合はターゲットを生成
    let hasTarget = state.wordsOnScreen.some(w => w.isTarget);
    
    if (!hasTarget) {
        wordData = state.targetWord;
        isTarget = true;
    } else {
        // ダミー単語を生成
        let dummies = wordManager.getDummyWords(state.targetWord.id, 1);
        wordData = dummies[0];
    }

    // 要素の作成
    let el = document.createElement('div');
    el.className = 'word-entity';
    el.innerText = wordData.text;

    // 初期位置（画面外からランダムに）
    let startEdge = Math.floor(Math.random() * 4); // 0:上, 1:右, 2:下, 3:左
    let x, y;
    if (startEdge === 0) { x = Math.random() * window.innerWidth; y = -50; }
    else if (startEdge === 1) { x = window.innerWidth + 50; y = Math.random() * window.innerHeight; }
    else if (startEdge === 2) { x = Math.random() * window.innerWidth; y = window.innerHeight + 50; }
    else { x = -50; y = Math.random() * window.innerHeight; }

    // 速度（レベルによって速くする）
    let speedMult = state.level === 'hard' ? 200 : (state.level === 'normal' ? 150 : 100);
    let vx = (Math.random() - 0.5) * speedMult;
    let vy = (Math.random() - 0.5) * speedMult;

    // 画面中央へ向かうベクトルを少し足す
    let centerX = window.innerWidth / 2;
    let centerY = window.innerHeight / 2;
    vx += (centerX - x) * 0.1;
    vy += (centerY - y) * 0.1;

    let wordObj = { el, id: wordData.id, isTarget, x, y, vx, vy };
    
    // イベントリスナー (タップとスワイプ検出用)
    setupWordInteraction(wordObj);

    wordsContainer.appendChild(el);
    state.wordsOnScreen.push(wordObj);
}

// タップ/スワイプのインタラクション設定
function setupWordInteraction(wordObj) {
    let el = wordObj.el;
    let startX, startY;
    let startTime;
    let isDragging = false;

    el.addEventListener('pointerdown', (e) => {
        if (!state.isPlaying) return;
        startX = e.clientX;
        startY = e.clientY;
        startTime = Date.now();
        isDragging = true;
        el.classList.add('active');
        e.stopPropagation();
        
        // ターゲットにカーソルを寄せるエフェクト
        cursor.x = startX;
        cursor.y = startY;
    });

    // スワイプ検出のためdocumentレベルで監視
    const onPointerUp = (e) => {
        if (!isDragging) return;
        isDragging = false;
        el.classList.remove('active');

        let endX = e.clientX;
        let endY = e.clientY;
        let dx = endX - startX;
        let dy = endY - startY;
        let dist = Math.sqrt(dx*dx + dy*dy);
        let timeElapsed = Date.now() - startTime;

        if (dist < 20) {
            // タップ（キャッチ）判定
            handleCatch(wordObj);
        } else if (dist > 50 && timeElapsed < 500) {
            // スワイプ（回避・弾く）判定
            handleSwipe(wordObj, dx, dy);
        }

        document.removeEventListener('pointerup', onPointerUp);
    };

    el.addEventListener('pointerdown', () => {
        document.addEventListener('pointerup', onPointerUp);
    });
}

function handleCatch(wordObj) {
    removeWord(wordObj);
    
    if (wordObj.isTarget) {
        // 正解！
        createParticles(wordObj.x, wordObj.y, '#00ff88');
        state.combo++;
        if (state.combo > state.maxCombo) state.maxCombo = state.combo;
        state.score += 100 * state.combo; // コンボボーナス
        wordManager.recordSuccess(wordObj.id);
        
        showFeedback('SUCCESS!', 'good');
        updateHUD();
        setNewTarget();
    } else {
        // 不正解！
        createParticles(wordObj.x, wordObj.y, '#ff2a85');
        state.combo = 0;
        state.score = Math.max(0, state.score - 50); // ペナルティ
        wordManager.recordMistake(state.targetWord.id); // ターゲットの復習度を上げる
        
        showFeedback('MISS!', 'bad');
        updateHUD();
    }
}

function handleSwipe(wordObj, dx, dy) {
    // スワイプで画面外へ飛ばす
    wordObj.vx = dx * 5;
    wordObj.vy = dy * 5;
    
    // スワイプしたのがダミーならOK（邪魔なものをどけた）
    if (!wordObj.isTarget) {
        state.score += 10; // 小ボーナス
        createParticles(wordObj.x, wordObj.y, '#00f0ff');
    } else {
        // 正解を飛ばしてしまったらペナルティ
        state.combo = 0;
        showFeedback('SWIPED TARGET!', 'bad');
        wordManager.recordMistake(wordObj.id);
    }
    updateHUD();
    
    // 少ししたら消す
    setTimeout(() => {
        removeWord(wordObj);
    }, 500);
}

function removeWord(wordObj) {
    let index = state.wordsOnScreen.indexOf(wordObj);
    if (index > -1) {
        state.wordsOnScreen.splice(index, 1);
        wordObj.el.remove();
    }
}

function setNewTarget() {
    state.targetWord = wordManager.getNextTargetWord();
    ui.target.innerText = state.targetWord.meaning;
    
    // 画面上の現在の単語をリセットする（新しいターゲットを早く出すため）
    // 邪魔な単語をいくつか残し、ターゲットがない場合は次ループでspawnされる
}

function updateHUD() {
    ui.score.innerText = state.score;
    if (state.combo > 1) {
        ui.comboBox.classList.remove('hidden');
        ui.combo.innerText = state.combo;
        
        // アニメーションのリセット
        ui.comboBox.style.animation = 'none';
        void ui.comboBox.offsetWidth; // リフロー
        ui.comboBox.style.animation = 'pop 0.3s ease-out';
    } else {
        ui.comboBox.classList.add('hidden');
    }
}

function showFeedback(text, type) {
    ui.feedback.innerText = text;
    ui.feedback.className = type === 'good' ? 'feedback-good' : 'feedback-bad';
    ui.feedback.classList.remove('hidden');
    
    ui.feedback.style.opacity = 1;
    ui.feedback.style.transform = 'translateY(0)';
    
    setTimeout(() => {
        ui.feedback.style.opacity = 0;
        ui.feedback.style.transform = 'translateY(-20px)';
    }, 500);
}

// パーティクルエフェクト
function createParticles(x, y, color) {
    for (let i = 0; i < 10; i++) {
        let p = document.createElement('div');
        p.className = 'particle';
        p.style.background = color;
        p.style.boxShadow = `0 0 10px ${color}`;
        p.style.left = x + 'px';
        p.style.top = y + 'px';
        effectsContainer.appendChild(p);

        let angle = Math.random() * Math.PI * 2;
        let speed = Math.random() * 100 + 50;
        let vx = Math.cos(angle) * speed;
        let vy = Math.sin(angle) * speed;

        let start = performance.now();
        function animate(time) {
            let dt = (time - start) / 1000;
            if (dt > 0.5) {
                p.remove();
                return;
            }
            p.style.transform = `translate(${vx * dt}px, ${vy * dt}px) scale(${1 - dt*2})`;
            requestAnimationFrame(animate);
        }
        requestAnimationFrame(animate);
    }
}

// 星の生成
function createStars() {
    const starContainers = [
        { id: 'stars', count: 50, size: 2, speed: 10 },
        { id: 'stars2', count: 30, size: 3, speed: 20 },
        { id: 'stars3', count: 15, size: 4, speed: 30 }
    ];

    starContainers.forEach(conf => {
        let container = document.getElementById(conf.id);
        let shadowBox = [];
        for (let i = 0; i < conf.count; i++) {
            let x = Math.random() * window.innerWidth;
            let y = Math.random() * window.innerHeight;
            shadowBox.push(`${x}px ${y}px #FFF`);
        }
        
        // 疑似要素ではなく実際のDOMに設定
        container.style.boxShadow = shadowBox.join(', ');
        container.style.width = conf.size + 'px';
        container.style.height = conf.size + 'px';
        container.style.borderRadius = '50%';
        container.style.background = 'transparent';
        
        // CSSアニメーション用に追加
        container.style.animation = `animStar ${conf.speed}s linear infinite`;
    });
    
    // スタイルタグを追加してアニメーション定義
    let style = document.createElement('style');
    style.innerHTML = `
    @keyframes animStar {
        from { transform: translateY(0px); }
        to { transform: translateY(-${window.innerHeight}px); }
    }`;
    document.head.appendChild(style);
}

// 初期化
window.onload = () => {
    createStars();
};
