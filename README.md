# Atlas Anatômico 3D

Plataforma de educação em saúde com Realidade Aumentada baseada em marcadores ArUco. Um modelo 3D interativo é ancorado sobre o marcador físico em tempo real, com navegação por estruturas anatômicas e quiz integrado.

## Módulos disponíveis

| Sistema | Marcador ArUco | Estruturas |
|---|---|---|
| Cardiovascular | #0 | Aorta, Tronco Pulmonar, Ventrículo Direito, Ventrículo Esquerdo |
| Respiratório | #1 | Traqueia, Brônquios, Lobos, Pleura, Diafragma, Hilo |
| Estômago | #2 | Cárdia, Fundo Gástrico, Corpo, Antro Pilórico, Piloro |

## Funcionalidades

- **Ancoragem AR real** — pose estimation via `cv2.solvePnP` projeta o modelo 3D exatamente sobre o marcador
- **Debounce de detecção** — 3 frames consecutivos sem detecção antes de esconder o modelo (evita flickering)
- **WebSocket** — backend empurra detecções a ~33 fps sem polling
- **3 níveis pedagógicos** — Leigo / Estudante / Clínico com descrições progressivas por estrutura
- **Tour guiado** — navegação sequencial por hotspots com câmera focada automaticamente
- **Quiz por estrutura** — pergunta de múltipla escolha com feedback imediato
- **Controle de animação** — play/pause e controle de velocidade (BPM) para o coração animado

## Estrutura do projeto

```
arucos/
├── app.py                    # Flask: rotas HTTP, MJPEG e WebSocket
├── cam.py                    # Classe Cam — captura, detecção ArUco e pose estimation
├── config.py                 # Constantes: câmera, marcador, extensões permitidas
├── pyproject.toml
├── .gitignore
└── static/
    ├── index.html            # Markup — telas Home, Intro e AR
    ├── style.css             # Estilos (glassmorphism, tooltips, animações)
    ├── main.js               # Lógica do cliente (WebSocket, tour, quiz, BPM)
    ├── sistemas_config.json  # Conteúdo didático separado do código
    ├── human_body.glb
    ├── heart_-_animated_anatomical_3d_model.glb
    ├── Meshy_AI_Human_lungs_3D_model__0506165807_texture.glb
    └── stomach_-_organ.glb
```

## Requisitos

- Python 3.12+
- Webcam
- Marcadores ArUco impressos (`DICT_4X4_50`, IDs 0, 1 e 2) — tamanho recomendado: 8 cm

## Instalação e execução

```bash
# Instalar dependências (recomendado: uv)
uv sync

# Ou com pip
pip install flask flask-sock opencv-python

# Executar
python app.py
```

Acesse [http://localhost:5000](http://localhost:5000) no navegador.

### Variáveis de ambiente

| Variável | Padrão | Descrição |
|---|---|---|
| `CAMERA_INDEX` | `1` | Índice da câmera (0 = built-in, 1 = USB externa) |
| `MARKER_SIZE_M` | `0.08` | Tamanho físico do marcador em metros |

```bash
CAMERA_INDEX=0 python app.py
```

## Como usar

1. Abra o app e selecione um sistema na tela inicial clicando no hotspot do corpo humano
2. Leia as instruções na tela de introdução e imprima o marcador ArUco indicado
3. Posicione o marcador na frente da câmera — o modelo 3D aparece ancorado sobre ele
4. Use os botões de hotspot no modelo para navegar pelas estruturas
5. Alterne o nível pedagógico (Leigo / Estudante / Clínico) conforme necessário
6. Responda o quiz de cada estrutura para fixar o conteúdo

## Stack técnica

| Camada | Tecnologia |
|---|---|
| Backend | Python 3.12, Flask 3, flask-sock |
| Visão computacional | OpenCV 4 — `DICT_4X4_50`, `CORNER_REFINE_SUBPIX`, `SOLVEPNP_IPPE_SQUARE` |
| Comunicação | WebSocket (push ~33 fps) + MJPEG stream |
| Frontend | HTML/CSS/JS puro, [Google Model Viewer](https://modelviewer.dev/) |
| Modelos 3D | GLB (GLTF Binary) |
