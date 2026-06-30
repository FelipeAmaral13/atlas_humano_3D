const BPM_FAIXAS = [
    { max: 0.4, label: 'Bradicardia (< 50 BPM)',  tick: 'Bradicardia'  },
    { max: 0.8, label: 'Repouso (60 BPM)',         tick: 'Repouso'      },
    { max: 1.3, label: 'Ativo (80–100 BPM)',       tick: 'Ativo'        },
    { max: 1.9, label: 'Exercício (120–150 BPM)',  tick: 'Exercício'    },
    { max: 2.5, label: 'Esforço máx. (180+ BPM)', tick: 'Esforço máx.' },
    { max: 99,  label: 'Taquicardia extrema',      tick: 'Taquicardia'  },
];

// ── Estado ────────────────────────────────────────────────────────────────────
let SISTEMAS_CONFIG = {};
let sistemaAtivo   = null;
let nivelAtual     = 'leigo';
let isPlaying      = true;
let tourIndex      = -1;
let wsDeteccao     = null;

const infoPanel = document.getElementById('info-panel');
const quizPanel = document.getElementById('quiz-panel');

// ── Inicialização ─────────────────────────────────────────────────────────────
async function init() {
    const res = await fetch('/sistemas_config.json');
    SISTEMAS_CONFIG = await res.json();

    document.querySelectorAll('[data-sistema]').forEach(btn => {
        btn.addEventListener('click', () => abrirIntro(btn.dataset.sistema));
    });

    document.getElementById('btn-fechar').addEventListener('click', fecharAR);
    document.getElementById('btn-playpause').addEventListener('click', alternarAnimacao);
    document.getElementById('bpm-slider').addEventListener('input', e => alterarBPM(e.target.value));
    document.getElementById('btn-tour-anterior').addEventListener('click', () => navegarTour(-1));
    document.getElementById('btn-tour-proximo').addEventListener('click', () => navegarTour(1));

    document.querySelectorAll('.nivel-btn').forEach(btn => {
        btn.addEventListener('click', () => trocarNivel(btn.dataset.nivel));
    });

    document.querySelectorAll('.modelo-anatomico').forEach(viewer => {
        viewer.addEventListener('camera-change', e => {
            if (e.detail?.source === 'user-interaction') viewer.autoRotate = false;
        });
    });
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function getModeloAtivo() {
    if (!sistemaAtivo) return null;
    return document.getElementById(SISTEMAS_CONFIG[sistemaAtivo].idModelo);
}

function labelBPM(val) {
    const v = parseFloat(val);
    return BPM_FAIXAS.find(f => v <= f.max)?.label ?? 'Taquicardia extrema';
}

function tickBPM(val) {
    const v = parseFloat(val);
    return BPM_FAIXAS.find(f => v <= f.max)?.tick ?? 'Taquicardia';
}

// ── Navegação entre telas ─────────────────────────────────────────────────────
function mostrarTela(id) {
    document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
}

function abrirIntro(sistema) {
    const cfg   = SISTEMAS_CONFIG[sistema];
    const intro = cfg.intro;

    document.getElementById('intro-badge').textContent    = intro.badge;
    document.getElementById('intro-titulo').textContent   = intro.titulo;
    document.getElementById('intro-objetivo').textContent = intro.objetivo;
    document.getElementById('intro-aruco-id').textContent = `#${cfg.idAruco}`;

    const ul = document.getElementById('intro-topicos');
    ul.innerHTML = '';
    intro.topicos.forEach(t => {
        const li = document.createElement('li');
        li.textContent = t;
        ul.appendChild(li);
    });

    document.getElementById('btn-iniciar').onclick = () => abrirAR(sistema);
    mostrarTela('view-intro');
}

function abrirAR(sistema) {
    sistemaAtivo = sistema;
    const cfg = SISTEMAS_CONFIG[sistema];

    document.getElementById('modulo-titulo').textContent = cfg.titulo;
    document.querySelectorAll('.modelo-anatomico').forEach(el => {
        el.style.display = 'none';
        el.style.removeProperty('left');
        el.style.removeProperty('top');
        el.style.removeProperty('width');
        el.style.removeProperty('height');
    });

    document.getElementById('btn-playpause').parentElement.style.display =
        cfg.temAnimacao ? 'flex' : 'none';

    tourIndex = -1;
    document.getElementById('tour-step').textContent = 'Livre';
    infoPanel.classList.remove('visible');
    quizPanel.classList.remove('visible');

    document.getElementById('video-bg').src = '/video_feed';
    iniciarWebSocket();
    mostrarTela('view-ar');
}

function fecharAR() {
    if (wsDeteccao) { wsDeteccao.close(); wsDeteccao = null; }
    document.getElementById('video-bg').src = '';
    sistemaAtivo = null;
    tourIndex    = -1;
    document.getElementById('tour-step').textContent = 'Livre';
    infoPanel.classList.remove('visible');
    quizPanel.classList.remove('visible');
    mostrarTela('view-home');
}

// ── WebSocket + ancoragem ─────────────────────────────────────────────────────
function iniciarWebSocket() {
    if (wsDeteccao) wsDeteccao.close();

    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    wsDeteccao = new WebSocket(`${proto}://${location.host}/ws`);

    wsDeteccao.onmessage = evt => {
        if (!sistemaAtivo) return;
        processarDeteccao(JSON.parse(evt.data));
    };

    wsDeteccao.onclose = () => {
        if (sistemaAtivo) setTimeout(iniciarWebSocket, 500);
    };
}

function processarDeteccao(data) {
    const cfg      = SISTEMAS_CONFIG[sistemaAtivo];
    const statusBox = document.getElementById('status-box');
    const modelo   = getModeloAtivo();
    if (!modelo) return;

    const pose = data.poses?.[cfg.idAruco];

    if (pose) {
        const vw     = window.innerWidth;
        const vh     = window.innerHeight;
        const sizePx = Math.round(Math.min(Math.max(pose.size * 4, 0.25), 0.85) * vw);
        const leftPx = Math.round(pose.cx * vw - sizePx / 2);
        const topPx  = Math.round(pose.cy * vh - sizePx / 2);

        modelo.style.display = 'block';
        modelo.style.left    = `${leftPx}px`;
        modelo.style.top     = `${topPx}px`;
        modelo.style.width   = `${sizePx}px`;
        modelo.style.height  = `${sizePx}px`;

        statusBox.textContent        = `Marcador ${cfg.idAruco} detectado`;
        statusBox.style.borderColor  = 'var(--good)';
        statusBox.style.color        = 'var(--good)';
    } else {
        modelo.style.display         = 'none';
        statusBox.textContent        = `Aguardando ArUco ${cfg.idAruco}`;
        statusBox.style.borderColor  = 'var(--bad)';
        statusBox.style.color        = 'var(--bad)';
        infoPanel.classList.remove('visible');
        quizPanel.classList.remove('visible');
    }
}

// ── Tour guiado ───────────────────────────────────────────────────────────────
function focarHotspot(indice) {
    tourIndex = indice;
    atualizarInterfaceGuiada();
}

function atualizarInterfaceGuiada() {
    if (!sistemaAtivo) return;
    const cfg = SISTEMAS_CONFIG[sistemaAtivo];
    if (tourIndex < 0 || tourIndex >= cfg.pontos.length) return;

    const ponto  = cfg.pontos[tourIndex];
    const modelo = getModeloAtivo();

    const btnAlvo = modelo.querySelector(`[slot="${ponto.id}"]`);
    if (btnAlvo) {
        modelo.cameraTarget = btnAlvo.getAttribute('data-target') || 'auto auto auto';
        modelo.cameraOrbit  = btnAlvo.getAttribute('data-orbit')  || 'auto auto auto';
        modelo.querySelectorAll('.Hotspot').forEach(b => b.classList.remove('active'));
        btnAlvo.classList.add('active');
    }

    document.getElementById('info-title').textContent = ponto.n;
    document.getElementById('info-tag').textContent   = ponto.t;
    document.getElementById('info-desc').textContent  =
        typeof ponto.d === 'string' ? ponto.d : (ponto.d[nivelAtual] ?? ponto.d.leigo);

    infoPanel.classList.add('visible');
    document.getElementById('tour-step').textContent = `${tourIndex + 1} / ${cfg.pontos.length}`;
    renderizarQuiz(ponto.quiz);
}

function navegarTour(direcao) {
    if (!sistemaAtivo) return;
    const cfg = SISTEMAS_CONFIG[sistemaAtivo];
    if (cfg.pontos.length === 0) return;

    tourIndex += direcao;
    if (tourIndex < 0) tourIndex = cfg.pontos.length - 1;
    if (tourIndex >= cfg.pontos.length) tourIndex = 0;

    const modelo = getModeloAtivo();
    if (modelo) modelo.autoRotate = false;
    atualizarInterfaceGuiada();
}

// ── Quiz ──────────────────────────────────────────────────────────────────────
function renderizarQuiz(quiz) {
    if (!quiz) { quizPanel.classList.remove('visible'); return; }

    document.getElementById('quiz-pergunta').textContent = quiz.pergunta;
    document.getElementById('quiz-feedback').textContent = '';

    const opcoesEl = document.getElementById('quiz-opcoes');
    opcoesEl.innerHTML = '';
    quiz.opcoes.forEach((op, i) => {
        const btn = document.createElement('button');
        btn.className   = 'quiz-opcao';
        btn.textContent = op;
        btn.addEventListener('click', () => responderQuiz(i, quiz, opcoesEl));
        opcoesEl.appendChild(btn);
    });

    quizPanel.classList.add('visible');
}

function responderQuiz(indice, quiz, opcoesEl) {
    opcoesEl.querySelectorAll('.quiz-opcao').forEach((b, i) => {
        b.classList.remove('correta', 'errada');
        if (i === quiz.correta) b.classList.add('correta');
        else if (i === indice)  b.classList.add('errada');
        b.disabled = true;
    });

    const feedback = document.getElementById('quiz-feedback');
    const acertou  = indice === quiz.correta;
    feedback.textContent = (acertou ? '✓ ' : '✗ Não exatamente. ') + quiz.feedback;
    feedback.style.color = acertou ? 'var(--good)' : 'var(--bad)';
}

// ── Animação e BPM ────────────────────────────────────────────────────────────
function alternarAnimacao() {
    const modelo = getModeloAtivo();
    if (!modelo) return;
    const btn = document.getElementById('btn-playpause');
    if (isPlaying) {
        modelo.pause();
        btn.textContent = 'Retomar';
        btn.classList.add('active-toggle');
    } else {
        modelo.play();
        btn.textContent = 'Pausar';
        btn.classList.remove('active-toggle');
    }
    isPlaying = !isPlaying;
}

function alterarBPM(valor) {
    const modelo = getModeloAtivo();
    if (modelo) modelo.timeScale = parseFloat(valor);
    document.getElementById('bpm-label').textContent      = labelBPM(valor);
    document.getElementById('bpm-tick-atual').textContent = tickBPM(valor);
}

// ── Nível pedagógico ──────────────────────────────────────────────────────────
function trocarNivel(nivel) {
    nivelAtual = nivel;
    document.querySelectorAll('.nivel-btn').forEach(b => {
        b.classList.toggle('ativo', b.dataset.nivel === nivel);
    });
    if (infoPanel.classList.contains('visible') && sistemaAtivo && tourIndex >= 0) {
        const ponto = SISTEMAS_CONFIG[sistemaAtivo].pontos[tourIndex];
        if (ponto && typeof ponto.d !== 'string') {
            document.getElementById('info-desc').textContent = ponto.d[nivel] ?? ponto.d.leigo;
        }
    }
}

// focarHotspot precisa ser global — chamado por onclick inline nos slots do model-viewer
window.focarHotspot = focarHotspot;

document.addEventListener('DOMContentLoaded', init);
