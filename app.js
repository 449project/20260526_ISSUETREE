/**
 * How 이슈트리 작성 과제 템플릿 - 핵심 애플리케이션 스크립트 (v2.0 개선 최종판)
 */

// --- 1. 초기 기본 상태 데이터 정의 ---
const DEFAULT_TREE_DATA = {
  nodes: {},
  meta: {
    status: "editing", // "editing" | "submitted"
    evaluatorName: "",
    studentId: "",
    studentName: "",
    totalScore: "",
    totalComment: ""
  }
};

let treeData = JSON.parse(JSON.stringify(DEFAULT_TREE_DATA));

// 현재 역할 모드 ("writer" | "evaluation")
let currentRole = "writer";

// 캔버스 패닝(이동) 및 줌(확대/축소) 상태
let panState = {
  isDragging: false,
  startX: 0,
  startY: 0,
  translateX: 100, // 초기 오프셋
  translateY: 150,
  scale: 1.0       // 줌 기본 배율 (100%)
};

// 현재 더블클릭/수정 중인 노드 ID 기록
let currentActiveNodeId = null;

// --- 1.1 Web Audio API 오디오 합성 엔진 ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(type) {
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  
  const osc = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();
  osc.connect(gainNode);
  gainNode.connect(audioCtx.destination);
  
  const now = audioCtx.currentTime;
  
  if (type === 'like') {
    // 뾰로롱~ 주파수 급상승음 (좋아요, 댓글 등록)
    osc.type = 'sine';
    osc.frequency.setValueAtTime(350, now);
    osc.frequency.exponentialRampToValueAtTime(1400, now + 0.18);
    gainNode.gain.setValueAtTime(0.12, now);
    gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
    osc.start(now);
    osc.stop(now + 0.18);
  } else if (type === 'finish') {
    // 띠리링~ 청량한 크리스탈 하모니 (마무리 완료)
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.setValueAtTime(659.25, now + 0.08); // E5
    osc.frequency.setValueAtTime(783.99, now + 0.16); // G5
    gainNode.gain.setValueAtTime(0.15, now);
    gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.32);
    osc.start(now);
    osc.stop(now + 0.32);
  } else if (type === 'submit') {
    // 도-미-솔-도 경쾌하고 웅장한 팡파르! (제출 완료)
    osc.type = 'sine';
    osc.frequency.setValueAtTime(261.63, now); // C4
    osc.frequency.setValueAtTime(329.63, now + 0.08); // E4
    osc.frequency.setValueAtTime(392.00, now + 0.16); // G4
    osc.frequency.setValueAtTime(523.25, now + 0.24); // C5
    gainNode.gain.setValueAtTime(0.15, now);
    gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.6);
    osc.start(now);
    osc.stop(now + 0.6);
  }
}

// --- 1.2 이모지 폭죽 파티클 물리 엔진 ---
let emojiParticles = [];
let effectCanvas = null;
let effectCtx = null;

class EmojiParticle {
  constructor(x, y, emoji) {
    this.x = x;
    this.y = y;
    this.emoji = emoji;
    this.vx = (Math.random() - 0.5) * 8; // 좌우 분사
    this.vy = -Math.random() * 12 - 5;   // 위로 분사
    this.gravity = 0.4;
    this.alpha = 1.0;
    this.decay = Math.random() * 0.02 + 0.015;
    this.fontSize = Math.random() * 20 + 24; // 이모지 크기
    this.rotation = Math.random() * Math.PI * 2;
    this.vRotation = (Math.random() - 0.5) * 0.1;
  }
  
  update() {
    this.vy += this.gravity;
    this.x += this.vx;
    this.y += this.vy;
    this.rotation += this.vRotation;
    this.alpha -= this.decay;
  }
  
  draw(ctx) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.alpha);
    ctx.font = `${this.fontSize}px Arial`;
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rotation);
    ctx.fillText(this.emoji, -this.fontSize/2, this.fontSize/2);
    ctx.restore();
  }
}

function initEffectCanvas() {
  effectCanvas = document.getElementById("effect-canvas");
  if (!effectCanvas) return;
  effectCtx = effectCanvas.getContext("2d");
  resizeEffectCanvas();
  window.addEventListener("resize", resizeEffectCanvas);
  requestAnimationFrame(updateParticlesLoop);
}

function resizeEffectCanvas() {
  if (!effectCanvas) return;
  effectCanvas.width = window.innerWidth;
  effectCanvas.height = window.innerHeight;
}

function triggerEmojiFountain(x, y, emojiList) {
  if (!effectCtx) return;
  for (let i = 0; i < 18; i++) {
    const randomEmoji = emojiList[Math.floor(Math.random() * emojiList.length)];
    emojiParticles.push(new EmojiParticle(x, y, randomEmoji));
  }
}

function updateParticlesLoop() {
  if (!effectCtx) return;
  effectCtx.clearRect(0, 0, effectCanvas.width, effectCanvas.height);
  
  emojiParticles = emojiParticles.filter(p => p.alpha > 0);
  emojiParticles.forEach(p => {
    p.update();
    p.draw(effectCtx);
  });
  
  requestAnimationFrame(updateParticlesLoop);
}

// --- 2. DOM 요소 셀렉터 캐싱 ---
const dom = {
  viewport: document.getElementById("canvas-viewport"),
  canvasInner: document.getElementById("canvas-inner"),
  svg: document.getElementById("tree-connections"),
  columnsContainer: document.getElementById("tree-columns-container"),
  appModeBadge: document.getElementById("app-mode-badge"),
  sidebar: document.getElementById("evaluation-sidebar"),
  
  // 버튼들
  btnReset: document.getElementById("btn-reset"),
  btnSubmit: document.getElementById("btn-submit"),
  btnEditMode: document.getElementById("btn-edit-mode"),
  btnDownload: document.getElementById("btn-download"),
  btnCenter: document.getElementById("btn-center-canvas"),
  btnSaveEvaluation: document.getElementById("btn-save-evaluation"),
  
  // Premium v2.0 추가 버튼들
  btnToggleDark: document.getElementById("btn-toggle-dark"),
  btnTogglePeerSim: document.getElementById("btn-toggle-peer-sim"),
  
  // 줌 컨트롤러 필드
  btnZoomIn: document.getElementById("btn-zoom-in"),
  btnZoomOut: document.getElementById("btn-zoom-out"),
  btnZoomReset: document.getElementById("btn-zoom-reset"),
  zoomPercent: document.getElementById("zoom-percent"),
  
  // 종합평가 필드
  studentId: document.getElementById("student-id"),
  studentName: document.getElementById("student-name"),
  totalScore: document.getElementById("total-score"),
  totalComment: document.getElementById("total-comment"),
  
  // 모달 - 노드 에디터
  editorTitle: document.getElementById("editor-title"),
  nodeEditorModal: document.getElementById("node-editor-modal"),
  nodeTextInput: document.getElementById("node-text-input"),
  level3Options: document.getElementById("level3-options-container"),
  btnSaveNode: document.getElementById("btn-save-node"),
  btnCloseEditor: document.getElementById("btn-close-editor"),
  
  // 모달 - 고도화 소셜 및 다자 피드백
  nodeFeedbackModal: document.getElementById("node-feedback-modal"),
  feedbackModalTitle: document.getElementById("feedback-modal-title"),
  feedbackStudentText: document.getElementById("feedback-student-text"),
  btnCloseFeedback: document.getElementById("btn-close-feedback"),
  btnSaveFeedback: document.getElementById("btn-save-feedback"),
  feedbackModalFooter: document.getElementById("feedback-modal-footer"),
  
  // 소셜 필드들
  nodeLikesCount: document.getElementById("node-likes-count"),
  btnLikeNode: document.getElementById("btn-like-node"),
  nodeCommentsCount: document.getElementById("node-comments-count"),
  nodeCommentsList: document.getElementById("node-comments-list"),
  peerCommentInputGroup: document.getElementById("peer-comment-input-group"),
  peerCommentAuthor: document.getElementById("peer-comment-author"),
  peerCommentText: document.getElementById("peer-comment-text"),
  btnSaveComment: document.getElementById("btn-save-comment"),
  
  // 성찰 피드백 구역 (자기성찰 & 교수자평가)
  zoneSelfEvaluation: document.getElementById("zone-self-evaluation"),
  selfTagsBox: document.getElementById("self-tags-box"),
  selfCommentInput: document.getElementById("self-comment-input"),
  selfStaticDisplay: document.getElementById("self-static-display"),
  selfStaticTags: document.getElementById("self-static-tags"),
  selfStaticComment: document.getElementById("self-static-comment"),
  
  zoneProfessorEvaluation: document.getElementById("zone-professor-evaluation"),
  profTagsBox: document.getElementById("prof-tags-box"),
  profCommentInput: document.getElementById("prof-comment-input"),
  profStaticDisplay: document.getElementById("prof-static-display"),
  profStaticTags: document.getElementById("prof-static-tags"),
  profStaticComment: document.getElementById("prof-static-comment"),
  
  // 탭 버튼
  roleTabBar: document.getElementById("role-tab-bar"),
  tabWriter: document.getElementById("tab-writer"),
  tabEvaluation: document.getElementById("tab-evaluation"),
  btnDownloadMd: document.getElementById("btn-download-md"),
  
  // 모달 - 최상위 주제 설정
  rootSetupModal: document.getElementById("root-setup-modal"),
  rootNodeInput: document.getElementById("root-node-input"),
  btnStartTree: document.getElementById("btn-start-tree"),

  // Bottom Timeline Drawer
  timelineDrawer: document.getElementById("timeline-drawer"),
  timelineCountBadge: document.getElementById("timeline-count-badge"),
  timelineCardsRow: document.getElementById("timeline-cards-row"),
  btnToggleDrawer: document.getElementById("btn-toggle-drawer"),
  drawerHeader: document.getElementById("drawer-header")
};

// --- 3. 애플리케이션 초기화 및 이벤트 리스너 등록 ---
window.addEventListener("DOMContentLoaded", () => {
  loadDataFromStorage();
  initCanvasPanning();
  initEffectCanvas();
  setupEventListeners();
  renderTree();
  updateUIState();
  renderTimeline();
  restoreDarkMode();
  
  // 아이콘 렌더링
  lucide.createIcons();
});

// 데이터 로드
function loadDataFromStorage() {
  const savedData = localStorage.getItem("how_issue_tree_data");
  const savedPan = localStorage.getItem("how_issue_tree_pan");
  
  if (savedData) {
    treeData = JSON.parse(savedData);
    if (!treeData.meta) {
      treeData.meta = JSON.parse(JSON.stringify(DEFAULT_TREE_DATA.meta));
    }
    
    // 기존 노드 속성 및 타임라인 상태 마이그레이션 예외 처리
    Object.keys(treeData.nodes).forEach(id => {
      const node = treeData.nodes[id];
      if (node.likes === undefined) node.likes = 0;
      if (node.comments === undefined) node.comments = [];
      if (node.selfFeedback === undefined) node.selfFeedback = "";
      if (node.selfTags === undefined) node.selfTags = [];
      if (node.profFeedback === undefined) node.profFeedback = "";
      if (node.profTags === undefined) node.profTags = [];

      // 타임라인용 일정 및 상태 추가
      if (node.startDate === undefined) node.startDate = "";
      if (node.endDate === undefined) node.endDate = "";
      if (node.timelineStatus === undefined) node.timelineStatus = "todo";
    });
  }
  
  if (savedPan) {
    panState = JSON.parse(savedPan);
    if (panState.scale === undefined) panState.scale = 1.0;
  }
  
  applyCanvasTransform();
}

// 데이터 자동 저장
function saveDataToStorage() {
  localStorage.setItem("how_issue_tree_data", JSON.stringify(treeData));
  localStorage.setItem("how_issue_tree_pan", JSON.stringify({
    translateX: panState.translateX,
    translateY: panState.translateY,
    scale: panState.scale
  }));
}

// 캔버스 드래그 패닝 처리
function initCanvasPanning() {
  dom.viewport.addEventListener("mousedown", (e) => {
    if (e.target.closest(".node-card") || e.target.closest(".modal") || e.target.closest("aside") || e.target.closest("button") || e.target.closest(".timeline-drawer")) {
      return;
    }
    panState.isDragging = true;
    dom.viewport.style.cursor = "grabbing";
    panState.startX = e.clientX - panState.translateX;
    panState.startY = e.clientY - panState.translateY;
  });

  window.addEventListener("mousemove", (e) => {
    if (!panState.isDragging) return;
    panState.translateX = e.clientX - panState.startX;
    panState.translateY = e.clientY - panState.startY;
    applyCanvasTransform();
    drawConnections();
  });

  window.addEventListener("mouseup", () => {
    if (panState.isDragging) {
      panState.isDragging = false;
      dom.viewport.style.cursor = "grab";
      saveDataToStorage();
    }
  });

  dom.viewport.addEventListener("wheel", (e) => {
    e.preventDefault();
    const zoomStep = 0.05;
    if (e.deltaY < 0) {
      panState.scale = Math.min(2.0, parseFloat((panState.scale + zoomStep).toFixed(2)));
    } else {
      panState.scale = Math.max(0.3, parseFloat((panState.scale - zoomStep).toFixed(2)));
    }
    applyCanvasTransform();
    drawConnections();
    saveDataToStorage();
  }, { passive: false });
}

function applyCanvasTransform() {
  dom.canvasInner.style.transform = `translate(${panState.translateX}px, ${panState.translateY}px) scale(${panState.scale})`;
  if (dom.zoomPercent) {
    dom.zoomPercent.innerText = `${Math.round(panState.scale * 100)}%`;
  }
}

// 이벤트 리스너 바인딩
function setupEventListeners() {
  dom.btnStartTree.addEventListener("click", initRootNode);
  dom.btnCloseEditor.addEventListener("click", () => closeModal(dom.nodeEditorModal));
  dom.btnCloseFeedback.addEventListener("click", () => closeModal(dom.nodeFeedbackModal));
  dom.btnSaveNode.addEventListener("click", saveNodeText);
  dom.btnSaveFeedback.addEventListener("click", saveNodeFeedback);
  
  dom.btnReset.addEventListener("click", () => {
    if (confirm("정말로 모든 작성 내용을 삭제하고 처음부터 다시 시작하시겠습니까?\n이 작업은 되돌릴 수 없습니다.")) {
      localStorage.removeItem("how_issue_tree_data");
      treeData = JSON.parse(JSON.stringify(DEFAULT_TREE_DATA));
      updateUIState();
      renderTimeline();
      dom.rootSetupModal.classList.add("active");
      dom.rootNodeInput.value = "";
      renderTree();
    }
  });
  
  dom.btnSubmit.addEventListener("click", submitHomework);
  
  dom.btnEditMode.addEventListener("click", () => {
    if (confirm("자기 평가를 종료하고 다시 이슈트리를 수정하시겠습니까?")) {
      treeData.meta.status = "editing";
      saveDataToStorage();
      updateUIState();
      renderTree();
      renderTimeline();
    }
  });
  
  dom.btnDownload.addEventListener("click", downloadTreeImage);
  dom.btnDownloadMd.addEventListener("click", downloadMarkdownReport);
  dom.btnCenter.addEventListener("click", centerTree);
  dom.btnSaveEvaluation.addEventListener("click", saveTotalEvaluation);
  
  dom.btnZoomOut.addEventListener("click", () => {
    panState.scale = Math.max(0.3, parseFloat((panState.scale - 0.1).toFixed(1)));
    applyCanvasTransform();
    drawConnections();
    saveDataToStorage();
  });
  
  dom.btnZoomIn.addEventListener("click", () => {
    panState.scale = Math.min(2.0, parseFloat((panState.scale + 0.1).toFixed(1)));
    applyCanvasTransform();
    drawConnections();
    saveDataToStorage();
  });
  
  dom.btnZoomReset.addEventListener("click", () => {
    panState.scale = 1.0;
    applyCanvasTransform();
    drawConnections();
    saveDataToStorage();
  });

  dom.btnLikeNode.addEventListener("click", handleLikeNode);
  dom.btnSaveComment.addEventListener("click", handleAddComment);
  
  // 2원 통합 탭 클릭 이벤트 바인딩
  dom.tabWriter.addEventListener("click", () => switchRole("writer"));
  dom.tabEvaluation.addEventListener("click", () => switchRole("evaluation"));

  // Premium v2.0 이벤트 바인딩
  dom.btnToggleDark.addEventListener("click", toggleDarkMode);
  dom.btnTogglePeerSim.addEventListener("click", togglePeerSimulation);

  dom.btnToggleDrawer.addEventListener("click", toggleTimelineDrawer);
  dom.drawerHeader.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    toggleTimelineDrawer();
  });
}

// --- 4. 트리 코어 상태 관리 (CRUD) ---

// 루트 노드 생성
function initRootNode() {
  const rootText = dom.rootNodeInput.value.trim();
  if (!rootText) {
    alert("최상위 핵심 질문(How)을 입력해 주세요!");
    return;
  }
  
  const rootId = "node-" + Date.now();
  treeData.nodes = {
    [rootId]: {
      id: rootId,
      text: rootText,
      level: 1,
      parentId: null,
      children: [],
      decision: "none",
      likes: 0,
      comments: [],
      selfFeedback: "",
      selfTags: [],
      profFeedback: "",
      profTags: [],
      startDate: "",
      endDate: "",
      timelineStatus: "todo"
    }
  };
  
  treeData.meta.status = "editing";
  saveDataToStorage();
  closeModal(dom.rootSetupModal);
  updateUIState();
  renderTree();
  renderTimeline();
  centerTree();
}

// 노드 추가 (Level 1~5 지원)
function addNode(parentId) {
  if (treeData.meta.status === "submitted") return;
  
  const parentNode = treeData.nodes[parentId];
  if (!parentNode) return;
  
  if (parentNode.level === 3 && parentNode.decision === "finish") {
    alert("3단계에서 '마무리'로 확정한 분기에는 더 이상 하위 단계를 추가할 수 없습니다.");
    return;
  }
  
  const childId = "node-" + Date.now();
  const childLevel = parentNode.level + 1;
  
  const newNode = {
    id: childId,
    text: `어떻게 ${childLevel}단계 수준을 수행할 것인가?`,
    level: childLevel,
    parentId: parentId,
    children: [],
    decision: childLevel === 3 ? "continue" : "none",
    likes: 0,
    comments: [],
    selfFeedback: "",
    selfTags: [],
    profFeedback: "",
    profTags: [],
    startDate: "",
    endDate: "",
    timelineStatus: "todo"
  };
  
  treeData.nodes[childId] = newNode;
  parentNode.children.push(childId);
  
  saveDataToStorage();
  renderTree();
  renderTimeline();
  openNodeEditor(childId);
}

// 노드 삭제 (자식 서브트리 재귀 삭제 포함)
function deleteNode(nodeId) {
  if (treeData.meta.status === "submitted") return;
  
  const node = treeData.nodes[nodeId];
  if (!node) return;
  
  if (node.parentId === null) {
    alert("최상위 핵심 질문 노드는 삭제할 수 없습니다.");
    return;
  }
  
  if (confirm("이 노드와 여기에 연결된 모든 하위 노드가 함께 삭제됩니다.\n삭제하시겠습니까?")) {
    const parentNode = treeData.nodes[node.parentId];
    if (parentNode) {
      parentNode.children = parentNode.children.filter(id => id !== nodeId);
    }
    
    recursiveDelete(nodeId);
    
    saveDataToStorage();
    renderTree();
    renderTimeline();
  }
}

// 재귀 삭제 헬퍼 함수
function recursiveDelete(nodeId) {
  const node = treeData.nodes[nodeId];
  if (!node) return;
  
  if (node.children && node.children.length > 0) {
    node.children.forEach(childId => {
      recursiveDelete(childId);
    });
  }
  
  delete treeData.nodes[nodeId];
}

// --- 5. DOM 렌더링 엔진 ---

function renderTree() {
  dom.columnsContainer.innerHTML = "";
  
  const rootId = Object.keys(treeData.nodes).find(id => treeData.nodes[id].parentId === null);
  
  if (!rootId) {
    dom.rootSetupModal.classList.add("active");
    return;
  }
  
  const rootElement = buildTreeNodeDOM(rootId);
  dom.columnsContainer.appendChild(rootElement);
  
  requestAnimationFrame(() => {
    drawConnections();
  });
  
  lucide.createIcons();
}

// 가로형 트리를 계층적 Flexbox 구조로 렌더링하기 위한 DOM 빌더
function buildTreeNodeDOM(nodeId) {
  const node = treeData.nodes[nodeId];
  if (!node) return null;
  
  const isSubmitted = treeData.meta.status === "submitted";
  
  const wrapper = document.createElement("div");
  wrapper.className = "tree-node-wrapper";
  wrapper.setAttribute("data-node-id", nodeId);
  
  const card = document.createElement("div");
  card.className = `node-card level-${node.level}`;
  card.setAttribute("id", `card-${node.id}`);
  
  if (node.level === 3) {
    if (node.decision === "continue") {
      card.classList.add("continue-branch");
    } else if (node.decision === "finish") {
      card.classList.add("finish-branch");
    }
  }
  
  // 1. 성찰과 평가 입력 횟수 계산 (자기성찰 작성됨 + 교수자피드백 작성됨)
  const hasSelfFeedback = node.selfFeedback && node.selfFeedback.trim() || (node.selfTags && node.selfTags.length > 0);
  const hasProfFeedback = node.profFeedback && node.profFeedback.trim() || (node.profTags && node.profTags.length > 0);
  const evalCount = (hasSelfFeedback ? 1 : 0) + (hasProfFeedback ? 1 : 0);

  // 2. 하트와 하트 숫자는 항상 기본값으로 상시 노출.
  const likesCount = node.likes || 0;

  // 3. 성찰태그와 평가태그를 글상자(노드카드) 내부에 시각적으로 노출시킴
  let tagsHTML = "";
  const allNodeTags = [];
  if (node.selfTags && node.selfTags.length > 0) {
    node.selfTags.forEach(tid => allNodeTags.push({ tid, type: "self" }));
  }
  if (node.profTags && node.profTags.length > 0) {
    node.profTags.forEach(tid => allNodeTags.push({ tid, type: "prof" }));
  }
  if (allNodeTags.length > 0) {
    tagsHTML = `<div class="node-tags-preview" style="margin-top: 6px; display: flex; flex-wrap: wrap; gap: 4px;">` + 
      allNodeTags.map(tagObj => {
        const isPos = tagObj.tid.startsWith("sp") || tagObj.tid.startsWith("pp");
        const text = getTagName(tagObj.tid);
        return `<span class="mini-preview-tag ${isPos ? 'positive' : 'negative'}">${text}</span>`;
      }).join("") + `</div>`;
  }

  // 4. 가상 AI 튜터 뱃지 시각화 분석
  const aiResult = analyzeNodeText(node);
  let aiBadgeHTML = "";
  if (node.level > 1) {
    if (aiResult.status === "perfect") {
      aiBadgeHTML = `<span class="node-master-badge" title="AI 학습 코치: 구체성 탁월! ⭐"><i data-lucide="star" style="width:10px;height:10px;fill:#10b981;stroke:#10b981;"></i></span>`;
    } else {
      aiBadgeHTML = `<span class="node-ai-badge" title="AI 코치 진단: 구체성 보완 필요 💡"><i data-lucide="lightbulb" style="width:10px;height:10px;"></i></span>`;
    }
  }

  let levelText = `${node.level}단계 How`;
  if (node.level === 1) levelText = "최상위 How";
  
  let actionBadgeHTML = "";
  if (node.level === 3 && node.decision === "finish") {
    actionBadgeHTML = `<span class="badge badge-finish"><i data-lucide="check" style="width:10px;height:10px;"></i> 마무리</span>`;
  } else if (node.level === 3 && node.decision === "continue") {
    actionBadgeHTML = `<span class="badge badge-continue"><i data-lucide="arrow-right" style="width:10px;height:10px;"></i> 계속</span>`;
  } else if (node.level > 3) {
    // 액션플랜 상태가 완료된 경우 Done 배지 표기
    if (node.timelineStatus === "done") {
      actionBadgeHTML = `<span class="badge badge-finish"><i data-lucide="check-circle" style="width:10px;height:10px;"></i> 실천완료</span>`;
    } else if (node.timelineStatus === "doing") {
      actionBadgeHTML = `<span class="badge badge-continue" style="background:#fef3c7; color:#78350f; border-color:#f59e0b;"><i data-lucide="play" style="width:10px;height:10px;"></i> 실천 중</span>`;
    } else {
      actionBadgeHTML = `<span class="badge badge-continue">${node.level}단계</span>`;
    }
  }
  
  card.innerHTML = `
    <div class="node-card-header">
      <span class="node-level-tag">${levelText}</span>
      <div class="node-card-stats">
        <span class="stat-likes" title="응원 하트">
          <i data-lucide="heart" style="width:10px; height:10px; fill:#e11d48; stroke:#e11d48;"></i>
          <span>${likesCount}</span>
        </span>
        ${evalCount > 0 ? `
        <span class="stat-eval" title="성찰과 평가 입력 횟수: ${evalCount}회">
          <i data-lucide="edit-3" style="width:10px; height:10px; stroke:#059669;"></i>
          <span>${evalCount}회</span>
        </span>
        ` : ""}
        ${aiBadgeHTML}
      </div>
    </div>
    <div class="node-text">${escapeHtml(node.text)}</div>
    ${tagsHTML}
    <div class="node-actions">
      ${actionBadgeHTML}
      <div class="node-btn-group">
        ${!isSubmitted && node.parentId !== null ? `
          <button class="node-btn delete-btn" onclick="event.stopPropagation(); deleteNode('${node.id}')" title="이 노드 삭제">
            <i data-lucide="trash-2" style="width:12px;height:12px;"></i>
          </button>
        ` : ""}
        ${!isSubmitted && (node.level < 3 || (node.level === 3 && node.decision === "continue") || node.level > 3) ? `
          <button class="node-btn add-btn" onclick="event.stopPropagation(); addNode('${node.id}')" title="하위 단계 추가">
            <i data-lucide="plus" style="width:12px;height:12px;"></i>
          </button>
        ` : ""}
      </div>
    </div>
  `;
  
  card.addEventListener("click", () => {
    if (currentRole === "writer") {
      openNodeEditor(node.id);
    } else {
      openSocialFeedbackModal(node.id);
    }
  });
  
  wrapper.appendChild(card);
  
  if (node.children && node.children.length > 0) {
    const childrenContainer = document.createElement("div");
    childrenContainer.className = "children-container";
    
    node.children.forEach(childId => {
      const childDOM = buildTreeNodeDOM(childId);
      if (childDOM) {
        childrenContainer.appendChild(childDOM);
      }
    });
    
    wrapper.appendChild(childrenContainer);
  }
  
  return wrapper;
}

// --- 6. SVG 동적 연결선 드로잉 알고리즘 ---
function drawConnections() {
  const svg = dom.svg;
  svg.innerHTML = "";
  
  const canvasRect = dom.canvasInner.getBoundingClientRect();
  const wrappers = document.querySelectorAll(".tree-node-wrapper");
  
  wrappers.forEach(wrapper => {
    const parentId = wrapper.getAttribute("data-node-id");
    const parentCard = wrapper.querySelector(`#card-${parentId}`);
    if (!parentCard) return;
    
    const childrenContainer = wrapper.querySelector(".children-container");
    if (!childrenContainer) return;
    
    const childWrappers = childrenContainer.querySelectorAll(":scope > .tree-node-wrapper");
    childWrappers.forEach(childWrap => {
      const childId = childWrap.getAttribute("data-node-id");
      const childCard = childWrap.querySelector(`#card-${childId}`);
      if (!childCard) return;
      
      const parentRect = parentCard.getBoundingClientRect();
      const childRect = childCard.getBoundingClientRect();
      
      const x1 = (parentRect.right - canvasRect.left) / panState.scale;
      const y1 = ((parentRect.top + parentRect.height / 2) - canvasRect.top) / panState.scale;
      
      const x2 = (childRect.left - canvasRect.left) / panState.scale;
      const y2 = ((childRect.top + childRect.height / 2) - canvasRect.top) / panState.scale;
      
      const controlX = (x1 + x2) / 2;
      const pathData = `M ${x1} ${y1} C ${controlX} ${y1}, ${controlX} ${y2}, ${x2} ${y2}`;
      
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", pathData);
      
      const childNode = treeData.nodes[childId];
      if (childNode && childNode.level > 3 && isBranchFinished(childNode.parentId)) {
        path.setAttribute("class", "connection-path finish-line");
      } else {
        path.setAttribute("class", "connection-path");
      }
      
      svg.appendChild(path);
    });
  });
}

function isBranchFinished(parentId) {
  if (!parentId) return false;
  const parent = treeData.nodes[parentId];
  if (!parent) return false;
  if (parent.level === 3 && parent.decision === "finish") return true;
  return isBranchFinished(parent.parentId);
}

window.addEventListener("resize", drawConnections);

// --- 7. 노드 텍스트 편집 모달 (학생 모드) ---
function openNodeEditor(nodeId) {
  if (treeData.meta.status === "submitted") return;
  
  currentActiveNodeId = nodeId;
  const node = treeData.nodes[nodeId];
  if (!node) return;
  
  dom.editorTitle.innerText = `${node.level}단계 How 텍스트 편집`;
  dom.nodeTextInput.value = node.text;
  
  if (node.level === 3) {
    dom.level3Options.classList.remove("hidden");
    const optionRadio = dom.nodeEditorModal.querySelector(`input[name="level3-option"][value="${node.decision}"]`);
    if (optionRadio) {
      optionRadio.checked = true;
    }
  } else {
    dom.level3Options.classList.add("hidden");
  }
  
  openModal(dom.nodeEditorModal);
  dom.nodeTextInput.focus();
}

function saveNodeText() {
  if (!currentActiveNodeId) return;
  
  const textValue = dom.nodeTextInput.value.trim();
  if (!textValue) {
    alert("내용을 입력해 주세요!");
    return;
  }
  
  const node = treeData.nodes[currentActiveNodeId];
  if (node) {
    node.text = textValue;
    
    if (node.level === 3) {
      const selectedOption = dom.nodeEditorModal.querySelector('input[name="level3-option"]:checked').value;
      
      if (selectedOption === "finish" && node.children.length > 0) {
        if (confirm("마무리 모드로 전환 시, 이미 작성했던 하위 4단계 이후의 모든 내용이 영구 삭제됩니다. 진행하시겠습니까?")) {
          node.children.forEach(childId => {
            recursiveDelete(childId);
          });
          node.children = [];
        } else {
          dom.nodeEditorModal.querySelector('input[name="level3-option"][value="continue"]').checked = true;
          return;
        }
      }
      
      node.decision = selectedOption;
    }
    
    saveDataToStorage();
    renderTree();
    renderTimeline();
  }
  
  closeModal(dom.nodeEditorModal);
}

// --- 8. 고도화 다자 피드백 & 소셜 인터랙션 모달 구현 (v2.0 성찰과 평가 단일 통합) ---

function openSocialFeedbackModal(nodeId) {
  currentActiveNodeId = nodeId;
  const node = treeData.nodes[nodeId];
  if (!node) return;
  
  dom.feedbackStudentText.innerText = node.text;
  
  dom.nodeLikesCount.innerText = node.likes || 0;
  dom.nodeCommentsCount.innerText = node.comments ? node.comments.length : 0;
  renderCommentsList(node.comments);
  
  dom.feedbackModalTitle.innerHTML = `<i data-lucide="award" style="stroke:#10b981;"></i> 성찰과 평가 피드백`;
  
  // 1. 가상 AI 코치 피드백 진단 결과 영역 실시간 바인딩
  const aiBox = document.getElementById("ai-coaching-box");
  const aiTip = document.getElementById("ai-coaching-tip-text");
  if (aiBox && aiTip) {
    const aiResult = analyzeNodeText(node);
    aiBox.style.display = "block";
    if (node.level === 1) {
      aiBox.style.display = "none"; // 최상위는 코칭 제외
    } else if (aiResult.status === "perfect") {
      aiBox.style.background = "rgba(16, 185, 129, 0.05)";
      aiBox.style.borderColor = "rgba(16, 185, 129, 0.25)";
      aiTip.innerHTML = `🌟 <strong>AI 코치 칭찬:</strong> ${aiResult.feedback}`;
    } else {
      aiBox.style.background = "rgba(245, 158, 11, 0.05)";
      aiBox.style.borderColor = "rgba(245, 158, 11, 0.25)";
      aiTip.innerHTML = `💡 <strong>AI 코치 진단:</strong> ${aiResult.feedback}`;
    }
  }

  // 2. 자기 성찰 영역 활성화
  dom.zoneSelfEvaluation.querySelector(".eval-interactive-field").classList.remove("hidden");
  dom.selfCommentInput.classList.remove("hidden");
  dom.selfStaticDisplay.classList.add("hidden");
  dom.selfCommentInput.value = node.selfFeedback || "";
  setupTagsBoxInteractive("self", node.selfTags);
  
  // 3. 교수자 피드백 영역 활성화
  dom.zoneProfessorEvaluation.querySelector(".eval-interactive-field").classList.remove("hidden");
  dom.profCommentInput.classList.remove("hidden");
  dom.profStaticDisplay.classList.add("hidden");
  dom.profCommentInput.value = node.profFeedback || "";
  setupTagsBoxInteractive("prof", node.profTags);
  
  // 4. 동료 응원 댓글창 활성화 (통합 상태)
  dom.peerCommentInputGroup.classList.remove("hidden");
  dom.peerCommentAuthor.value = "";
  dom.peerCommentText.value = "";
  
  dom.feedbackModalFooter.classList.remove("hidden");
  
  openModal(dom.nodeFeedbackModal);
  lucide.createIcons();
}

function saveNodeFeedback() {
  if (!currentActiveNodeId) return;
  const node = treeData.nodes[currentActiveNodeId];
  if (!node) return;
  
  // 1. 자기 성찰 정보 저장
  node.selfFeedback = dom.selfCommentInput.value.trim();
  const activeSelfTags = [];
  dom.selfTagsBox.querySelectorAll(".feedback-tag.active").forEach(btn => {
    activeSelfTags.push(btn.getAttribute("data-tag-id"));
  });
  node.selfTags = activeSelfTags;
  
  // 2. 교수자 평가 정보 저장
  node.profFeedback = dom.profCommentInput.value.trim();
  const activeProfTags = [];
  dom.profTagsBox.querySelectorAll(".feedback-tag.active").forEach(btn => {
    activeProfTags.push(btn.getAttribute("data-tag-id"));
  });
  node.profTags = activeProfTags;
  
  playSound('finish');
  saveDataToStorage();
  renderTree();
  renderTimeline();
  closeModal(dom.nodeFeedbackModal);
}

function setupTagsBoxInteractive(prefix, activeTags) {
  const box = prefix === "self" ? dom.selfTagsBox : dom.profTagsBox;
  box.querySelectorAll(".feedback-tag").forEach(btn => {
    const tagId = btn.getAttribute("data-tag-id");
    btn.onclick = () => {
      btn.classList.toggle("active");
    };
    
    if (activeTags && activeTags.includes(tagId)) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });
}

function renderStaticTags(prefix, tagsList) {
  const container = prefix === "self" ? dom.selfStaticTags : dom.profStaticTags;
  container.innerHTML = "";
  
  if (!tagsList || tagsList.length === 0) {
    container.innerHTML = `<span style="font-size:11px;color:var(--text-light);font-style:italic;">등록된 태그가 없습니다.</span>`;
    return;
  }
  
  tagsList.forEach(tid => {
    const span = document.createElement("span");
    const isPos = tid.startsWith("sp") || tid.startsWith("pp");
    span.className = `mini-preview-tag ${isPos ? 'positive' : 'negative'}`;
    span.innerText = getTagName(tid);
    container.appendChild(span);
  });
}

function renderCommentsList(comments) {
  dom.nodeCommentsList.innerHTML = "";
  if (!comments || comments.length === 0) {
    dom.nodeCommentsList.innerHTML = `<p class="no-comments-tip">아직 달린 응원 댓글이 없습니다. 첫 따뜻한 격려를 남겨보세요!</p>`;
    return;
  }
  
  comments.forEach(c => {
    const item = document.createElement("div");
    item.className = "comment-item";
    item.innerHTML = `
      <div class="comment-meta">
        <span class="comment-author"><i data-lucide="user" style="width:10px;height:10px;"></i> ${escapeHtml(c.author)}</span>
        <span class="comment-time">${escapeHtml(c.timestamp)}</span>
      </div>
      <div class="comment-text">${escapeHtml(c.text)}</div>
    `;
    dom.nodeCommentsList.appendChild(item);
  });
  
  lucide.createIcons();
}

function handleLikeNode(e) {
  if (!currentActiveNodeId) return;
  const node = treeData.nodes[currentActiveNodeId];
  if (!node) return;
  
  node.likes = (node.likes || 0) + 1;
  dom.nodeLikesCount.innerText = node.likes;
  
  playSound('like');
  triggerEmojiFountain(e.clientX, e.clientY, ["💖", "💝", "😍", "👍", "🔥", "👏"]);
  
  saveDataToStorage();
  renderTree();
}

function handleAddComment() {
  if (!currentActiveNodeId) return;
  const node = treeData.nodes[currentActiveNodeId];
  if (!node) return;
  
  const author = dom.peerCommentAuthor.value.trim() || "익명 동료";
  const commentText = dom.peerCommentText.value.trim();
  
  if (!commentText) {
    alert("응원 댓글 내용을 입력해 주세요!");
    return;
  }
  
  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  
  const newComment = {
    author: author,
    text: commentText,
    timestamp: timeStr
  };
  
  if (!node.comments) node.comments = [];
  node.comments.push(newComment);
  
  dom.peerCommentText.value = "";
  dom.nodeCommentsCount.innerText = node.comments.length;
  renderCommentsList(node.comments);
  
  playSound('like');
  triggerEmojiFountain(window.innerWidth / 2, window.innerHeight / 2, ["🎉", "👏", "🔥", "✨"]);
  
  saveDataToStorage();
  renderTree();
}

function getTagName(tagId) {
  const names = {
    "sp1": "👍 논리 정합 우수",
    "sp2": "🎯 구체성 탁월",
    "sp3": "✨ 참신한 접근",
    "sn1": "🔍 논거 보완 필요",
    "sn2": "💡 구체화 권장",
    "sn3": "⚠️ 인과 불명확",
    
    "pp1": "👍 논리 정합 우수",
    "pp2": "🎯 구체성 탁월",
    "pp3": "✨ 참신한 접근",
    "pn1": "🔍 논거 보완 필요",
    "pn2": "💡 구체화 권장",
    "pn3": "⚠️ 인과 불명확"
  };
  return names[tagId] || tagId;
}

// --- 9. 과제 제출 및 모드 제어 ---
function submitHomework() {
  if (Object.keys(treeData.nodes).length === 0) {
    alert("작성된 이슈트리가 없습니다. 먼저 핵심 질문을 생성해 주세요.");
    return;
  }
  
  if (confirm("과제를 최종 제출하고 성찰과 평가 단계로 전환하시겠습니까?\n제출한 이후에는 더 이상 트리를 편집할 수 없으며, 성찰과 평가 모드로 전환됩니다.")) {
    treeData.meta.status = "submitted";
    saveDataToStorage();
    
    playSound('submit');
    switchRole("evaluation");
    triggerCelebration();
  }
}

function triggerCelebration() {
  const duration = 2.5 * 1000;
  const animationEnd = Date.now() + duration;
  const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 1000 };

  function randomInRange(min, max) {
    return Math.random() * (max - min) + min;
  }

  const interval = setInterval(function() {
    const timeLeft = animationEnd - Date.now();

    if (timeLeft <= 0) {
      return clearInterval(interval);
    }

    const particleCount = 50 * (timeLeft / duration);
    confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } }));
    confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } }));
  }, 250);
}

// 상태에 따라 헤더 배지, 사이드바, 사용 제한 스타일 및 클래스 동적 바인딩
function updateUIState() {
  const isSubmitted = treeData.meta.status === "submitted";
  
  if (isSubmitted) {
    dom.btnSubmit.classList.add("hidden");
    dom.btnReset.classList.add("hidden");
    dom.btnEditMode.classList.remove("hidden");
    
    dom.studentId.value = treeData.meta.studentId || "";
    dom.studentName.value = treeData.meta.studentName || "";
    dom.totalScore.value = treeData.meta.totalScore || "";
    dom.totalComment.value = treeData.meta.totalComment || "";
    
    dom.canvasInner.classList.add("submitted-readonly-canvas");

    // 성찰과 평가 탭 활성화
    dom.tabEvaluation.removeAttribute("disabled");
    dom.tabEvaluation.classList.remove("disabled");
    dom.tabEvaluation.title = "성찰과 평가 단계";
  } else {
    dom.btnSubmit.classList.remove("hidden");
    dom.btnReset.classList.remove("hidden");
    dom.btnEditMode.classList.add("hidden");
    
    dom.sidebar.classList.remove("active");
    
    dom.canvasInner.classList.remove("submitted-readonly-canvas");

    // 성찰과 평가 탭 비활성화
    dom.tabEvaluation.setAttribute("disabled", "true");
    dom.tabEvaluation.classList.add("disabled");
    dom.tabEvaluation.title = "과제 제출 후 활성화";

    // 만약 현재 역할이 writer가 아니면 writer로 복원
    if (currentRole !== "writer") {
      switchRole("writer");
    }
  }

  // 역할 탭 active 클래스 및 body 클래스 동기화
  dom.tabWriter.classList.toggle("active", currentRole === "writer");
  dom.tabEvaluation.classList.toggle("active", currentRole === "evaluation");
  document.body.className = "active-role-" + currentRole;

  // 배지 텍스트 및 클래스 바인딩
  if (currentRole === "writer") {
    dom.appModeBadge.className = "mode-badge student";
    dom.appModeBadge.innerHTML = `<i data-lucide="pen-tool"></i> 학생 작성 모드`;
    dom.sidebar.classList.remove("active");
  } else if (currentRole === "evaluation") {
    dom.appModeBadge.className = "mode-badge professor";
    dom.appModeBadge.innerHTML = `<i data-lucide="award"></i> 성찰과 평가 모드`;
    dom.sidebar.classList.add("active"); // 사이드바 활성화
  }
  
  lucide.createIcons();
}

// 학생 자기 평가 저장
function saveTotalEvaluation() {
  treeData.meta.studentId = dom.studentId.value.trim();
  treeData.meta.studentName = dom.studentName.value.trim();
  treeData.meta.evaluatorName = dom.studentName.value.trim(); // 호환성용
  
  treeData.meta.totalScore = dom.totalScore.value;
  treeData.meta.totalComment = dom.totalComment.value.trim();
  
  saveDataToStorage();
  alert("학생 자기 평가 결과가 안전하게 저장되었습니다.");
}

// --- 10. 고화질 이미지 캡처 및 다운로드 (html2canvas) ---
function downloadTreeImage() {
  alert("이슈트리를 고화질 이미지로 캡처 중입니다. 잠시만 기다려 주세요...");
  
  const isSubmitted = treeData.meta.status === "submitted";
  let tempEvalCard = null;

  if (isSubmitted) {
    tempEvalCard = document.createElement("div");
    tempEvalCard.className = "self-eval-summary-card social-summary-added";
    tempEvalCard.id = "temp-self-eval-card";
    
    const studentId = treeData.meta.studentId || "학번 미입력";
    const studentName = treeData.meta.studentName || "이름 미입력";
    const evalScore = treeData.meta.totalScore || "미지정";
    const evalComment = treeData.meta.totalComment || "작성된 총평이 없습니다.";

    // 소셜 피드백 통계 및 최신 댓글 수집
    let totalLikes = 0;
    let allComments = [];
    Object.keys(treeData.nodes).forEach(id => {
      const node = treeData.nodes[id];
      totalLikes += (node.likes || 0);
      if (node.comments && node.comments.length > 0) {
        node.comments.forEach(c => {
          allComments.push({
            author: c.author,
            text: c.text,
            timestamp: c.timestamp
          });
        });
      }
    });

    const latestComments = allComments.slice(-3).reverse();
    
    let socialHTML = "";
    if (totalLikes > 0 || allComments.length > 0) {
      socialHTML = `
        <div class="social-summary-box" style="margin-top: 14px; border-top: 1px dashed rgba(79, 70, 229, 0.15); padding-top: 12px; width: 100%;">
          <h3 style="font-size:12px; font-weight:800; color:var(--primary); display:flex; align-items:center; gap:4px; margin-bottom:8px;">
            <i data-lucide="message-square" style="width:12px; height:12px;"></i> 공동체 소셜 피드백
          </h3>
          <div style="font-size:11px; margin-bottom:8px; display:flex; gap:10px;">
            <span>❤️ 누적 하트: <strong>${totalLikes}</strong>개</span>
            <span>💬 전체 댓글: <strong>${allComments.length}</strong>개</span>
          </div>
      `;
      if (latestComments.length > 0) {
        socialHTML += `<div class="latest-comments-summary" style="display:flex; flex-direction:column; gap:6px;">`;
        latestComments.forEach(c => {
          socialHTML += `
            <div style="background:rgba(0,0,0,0.02); padding:6px 8px; border-radius:6px; font-size:10.5px; border-left:2.5px solid #f43f5e;">
              <div style="display:flex; justify-content:space-between; font-weight:700; color:#e11d48; margin-bottom:2px; font-size:9.5px;">
                <span>${escapeHtml(c.author)}</span>
                <span style="color:var(--text-light); font-weight:400;">(${escapeHtml(c.timestamp)})</span>
              </div>
              <div style="color:var(--text-main); word-break:break-all;">"${escapeHtml(c.text)}"</div>
            </div>
          `;
        });
        socialHTML += `</div>`;
      } else {
        socialHTML += `<p style="font-size:10px; color:var(--text-light); font-style:italic;">아직 달린 응원 댓글이 없습니다.</p>`;
      }
      socialHTML += `</div>`;
    }
    
    tempEvalCard.innerHTML = `
      <h2 class="social-header"><i data-lucide="award" style="width:18px;height:18px;stroke:#10b981;"></i> 자기 평가 성찰 리포트</h2>
      <div class="self-eval-meta-row" style="flex-direction: column; gap: 6px; align-items: flex-start;">
        <span><strong>학번:</strong> ${escapeHtml(studentId)}</span>
        <span><strong>이름:</strong> ${escapeHtml(studentName)}</span>
        <span class="self-eval-score-badge" style="margin-top: 4px;">${escapeHtml(evalScore)}</span>
      </div>
      <div class="form-group" style="gap: 4px; margin-top: 8px; width: 100%;">
        <label style="font-size:11px;font-weight:700;color:var(--text-muted);">자기 성찰 총평</label>
        <div class="self-eval-comment-box" style="width: 100%;">${escapeHtml(evalComment)}</div>
      </div>
      ${socialHTML}
    `;
    
    dom.columnsContainer.appendChild(tempEvalCard);
    lucide.createIcons();
  }

  const nodes = dom.canvasInner.querySelectorAll(".node-card");
  if (nodes.length === 0) {
    alert("저장할 트리가 존재하지 않습니다.");
    if (tempEvalCard) tempEvalCard.remove();
    return;
  }
  
  const canvasRect = dom.canvasInner.getBoundingClientRect();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  
  nodes.forEach(node => {
    const rect = node.getBoundingClientRect();
    const localLeft = rect.left - canvasRect.left;
    const localTop = rect.top - canvasRect.top;
    const localRight = rect.right - canvasRect.left;
    const localBottom = rect.bottom - canvasRect.top;
    
    if (localLeft < minX) minX = localLeft;
    if (localTop < minY) minY = localTop;
    if (localRight > maxX) maxX = localRight;
    if (localBottom > maxY) maxY = localBottom;
  });
  
  if (tempEvalCard) {
    const rect = tempEvalCard.getBoundingClientRect();
    const localLeft = rect.left - canvasRect.left;
    const localTop = rect.top - canvasRect.top;
    const localRight = rect.right - canvasRect.left;
    const localBottom = rect.bottom - canvasRect.top;
    
    if (localLeft < minX) minX = localLeft;
    if (localTop < minY) minY = localTop;
    if (localRight > maxX) maxX = localRight;
    if (localBottom > maxY) maxY = localBottom;
  }
  
  const padding = 60;
  const targetX = minX - padding;
  const targetY = minY - padding;
  const targetWidth = (maxX - minX) + (padding * 2);
  const targetHeight = (maxY - minY) + (padding * 2);
  
  html2canvas(dom.canvasInner, {
    useCORS: true,
    allowTaint: true,
    scale: 2,
    backgroundColor: document.body.classList.contains("dark-theme") ? "#0a0f1d" : "#f8fafc",
    x: targetX,
    y: targetY,
    width: targetWidth,
    height: targetHeight,
    logging: false
  }).then(canvas => {
    const imgData = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    
    const rootId = Object.keys(treeData.nodes).find(id => treeData.nodes[id].parentId === null);
    const rootNode = treeData.nodes[rootId];
    const rawName = rootNode ? rootNode.text.slice(0, 15) : "issue_tree";
    const fileName = `HOW_이슈트리_${rawName.replace(/[\s\?\/\\\:\*\?\"<>\|]/g, "_")}.png`;
    
    link.href = imgData;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    if (tempEvalCard) {
      tempEvalCard.remove();
      drawConnections();
    }
  }).catch(err => {
    console.error("이미지 캡처 오류:", err);
    alert("이미지 저장 중 오류가 발생했습니다. 브라우저 콘솔을 확인해 주세요.");
    if (tempEvalCard) {
      tempEvalCard.remove();
      drawConnections();
    }
  });
}

// --- 11. 화면 제어 및 편의 유틸리티 ---

// 다자간 역할 전환 제어
function switchRole(role) {
  if (treeData.meta.status !== "submitted" && role !== "writer") {
    alert("성찰과 평가 단계는 '과제 제출하기'를 완료한 후 사용하실 수 있습니다.");
    return;
  }
  
  currentRole = role;
  
  updateUIState();
  renderTree();
  renderTimeline();
}

// 마크다운 보고서로 내보내기 엔진
function downloadMarkdownReport() {
  const rootId = Object.keys(treeData.nodes).find(id => treeData.nodes[id].parentId === null);
  if (!rootId) {
    alert("작성된 이슈트리가 없습니다.");
    return;
  }
  
  const rootNode = treeData.nodes[rootId];
  const studentId = treeData.meta.studentId || "학번 미입력";
  const studentName = treeData.meta.studentName || "이름 미입력";
  const totalScore = treeData.meta.totalScore || "미지정";
  const totalComment = treeData.meta.totalComment || "작성된 총평이 없습니다.";
  
  let md = `# [HOW Action-Tree 성찰 보고서]\n\n`;
  md += `## 1. 작성자 및 성찰 기본 정보\n`;
  md += `- **학번:** ${studentId}\n`;
  md += `- **이름:** ${studentName}\n`;
  md += `- **자기 평가 등급:** ${totalScore}\n\n`;
  md += `### [자기 성찰 총평]\n`;
  md += `> ${totalComment.replace(/\n/g, '\n> ')}\n\n`;
  md += `---\n\n`;
  md += `## 2. 이슈트리 계층 논리 구조 (How 구조화)\n\n`;
  
  function buildNodeMarkdown(nodeId, depth = 0) {
    const node = treeData.nodes[nodeId];
    if (!node) return "";
    
    const indent = "  ".repeat(depth);
    let nodeLine = `${indent}- **[${node.level}단계 How]** ${node.text}`;
    
    if (node.level === 3 && node.decision === "finish") {
      nodeLine += ` [마무리 확정 🚩]`;
    }
    
    // 타임라인 상태 일정 출력 추가
    if (node.level === 3 && node.decision === "finish" || node.level >= 4) {
      const statusKr = node.timelineStatus === 'done' ? '완료' : node.timelineStatus === 'doing' ? '실천 중' : '대기';
      const schedule = (node.startDate || node.endDate) ? `(일정: ${node.startDate || '?'} ~ ${node.endDate || '?'})` : '(일정 미정)';
      nodeLine += ` [🚩 액션플랜 상태: ${statusKr} ${schedule}]`;
    }

    const likes = node.likes || 0;
    const commentCount = node.comments ? node.comments.length : 0;
    if (likes > 0 || commentCount > 0) {
      nodeLine += ` *(💖 하트 ${likes}개, 💬 댓글 ${commentCount}개)*`;
    }
    
    nodeLine += `\n`;
    
    if (node.selfFeedback || (node.selfTags && node.selfTags.length > 0)) {
      const selfTagsStr = node.selfTags.map(tid => getTagName(tid)).join(", ");
      nodeLine += `${indent}  - 🙋 **자기성찰:** ${node.selfFeedback || "의견 없음"}`;
      if (selfTagsStr) {
        nodeLine += ` *(태그: ${selfTagsStr})*`;
      }
      nodeLine += `\n`;
    }
    
    if (node.profFeedback || (node.profTags && node.profTags.length > 0)) {
      const profTagsStr = node.profTags.map(tid => getTagName(tid)).join(", ");
      nodeLine += `${indent}  - 👨‍🏫 **교수자지도:** ${node.profFeedback || "의견 없음"}`;
      if (profTagsStr) {
        nodeLine += ` *(태그: ${profTagsStr})*`;
      }
      nodeLine += `\n`;
    }
    
    if (node.comments && node.comments.length > 0) {
      node.comments.forEach(c => {
        nodeLine += `${indent}    - 💬 [${c.author}] ${c.text} (${c.timestamp})\n`;
      });
    }
    
    let result = nodeLine;
    if (node.children && node.children.length > 0) {
      node.children.forEach(childId => {
        result += buildNodeMarkdown(childId, depth + 1);
      });
    }
    
    return result;
  }
  
  md += buildNodeMarkdown(rootId);
  
  md += `\n---\n\n`;
  md += `*본 보고서는 **HOW Action-Tree v2.0** 시스템을 통해 생성되었습니다.*`;
  
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  const fileName = `HOW_이슈트리_성찰보고서_${studentName.replace(/[\s\?\/\\\:\*\?\"<>\|]/g, "_")}.md`;
  
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// 트리 중심으로 뷰포트 스크롤 정렬
function centerTree() {
  const rootId = Object.keys(treeData.nodes).find(id => treeData.nodes[id].parentId === null);
  if (!rootId) return;
  
  const rootCard = document.getElementById(`card-${rootId}`);
  if (!rootCard) return;
  
  const viewportWidth = dom.viewport.clientWidth;
  const viewportHeight = dom.viewport.clientHeight;
  
  const rootRect = rootCard.getBoundingClientRect();
  const canvasRect = dom.canvasInner.getBoundingClientRect();
  
  const localRootX = rootRect.left - canvasRect.left;
  const localRootY = rootRect.top - canvasRect.top;
  
  panState.translateX = (viewportWidth / 4) - localRootX;
  panState.translateY = (viewportHeight / 2) - localRootY - (rootRect.height / 2);
  
  applyCanvasTransform();
  drawConnections();
  saveDataToStorage();
}

// 모달 오픈/클로즈 유틸
function openModal(modalElement) {
  modalElement.classList.add("active");
}

function closeModal(modalElement) {
  modalElement.classList.remove("active");
  currentActiveNodeId = null;
}

// HTML 이스케이프 방지 샌드박싱
function escapeHtml(text) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, function(m) { return map[m]; });
}

// ==========================================
// HOW Action-Tree v2.0 - 4대 프리미엄 신규 함수 구현
// ==========================================

// 1. 다크모드 제어
function toggleDarkMode() {
  document.body.classList.toggle("dark-theme");
  const isDark = document.body.classList.contains("dark-theme");
  localStorage.setItem("how_issue_tree_dark", isDark ? "true" : "false");
  
  const icon = dom.btnToggleDark.querySelector("i");
  if (isDark) {
    icon.setAttribute("data-lucide", "sun");
  } else {
    icon.setAttribute("data-lucide", "moon");
  }
  lucide.createIcons();
}

function restoreDarkMode() {
  const savedDark = localStorage.getItem("how_issue_tree_dark");
  if (savedDark === "true") {
    document.body.classList.add("dark-theme");
    const icon = dom.btnToggleDark.querySelector("i");
    if (icon) icon.setAttribute("data-lucide", "sun");
    lucide.createIcons();
  }
}

// 2. 가상 AI 튜터 텍스트 구체성 분석 알고리즘
function analyzeNodeText(node) {
  const text = node.text || "";
  const trimmed = text.trim();
  
  if (node.level === 1) {
    return {
      status: "perfect",
      feedback: "최상위 질문의 목표 정의가 명확합니다. 어떻게 행동할지 하위 단계를 구체화해 보세요!"
    };
  }
  
  if (trimmed.length < 8) {
    return {
      status: "weak",
      feedback: "행동 계획이 너무 단순하고 추상적입니다. '구체적으로 무엇을 어떻게 할지' 행동 서술어로 확장해 보세요."
    };
  }
  
  const hasNumbers = /\d+/.test(trimmed);
  const units = /회|시간|분|일|주|개월|%|배|개|번|원|만|명|건|단계|시간씩/.test(trimmed);
  
  if (!hasNumbers || !units) {
    return {
      status: "suggest",
      feedback: "실천 계획에 수치적 목표(예: '주 3회', '하루 30분씩', '2배 향상')를 포함하면 실천력이 더 높아집니다!"
    };
  }
  
  const tools = /공부|작성|연습|학습|도구|사용|활용|통해|이용|비교|분석|정리|기록|피드백|계획|실행/.test(trimmed);
  if (!tools) {
    return {
      status: "suggest",
      feedback: "구체적으로 어떤 수단/도구(예: 도서관 활용, 스마트폰 앱, 학습 플래너 작성 등)를 쓸 것인지 추가해 보세요."
    };
  }
  
  return {
    status: "perfect",
    feedback: "실천 목표의 구체성과 행동 지향성이 매우 탁월합니다! 실천하기 가장 훌륭한 액션 플랜입니다. ⭐"
  };
}

// 3. 가상 동료 자동 참여 엔진 시뮬레이터
let peerSimInterval = null;

function togglePeerSimulation() {
  const isActive = dom.btnTogglePeerSim.classList.contains("active");
  
  if (isActive) {
    dom.btnTogglePeerSim.classList.remove("active");
    dom.btnTogglePeerSim.innerHTML = `<i data-lucide="users"></i> 동료 자동 참여`;
    clearInterval(peerSimInterval);
    peerSimInterval = null;
    alert("가상 동료들의 실시간 응원 시뮬레이터가 중지되었습니다.");
  } else {
    if (Object.keys(treeData.nodes).length === 0) {
      alert("생성된 이슈트리가 없습니다. 먼저 핵심 질문을 생성해 주세요!");
      return;
    }
    dom.btnTogglePeerSim.classList.add("active");
    dom.btnTogglePeerSim.innerHTML = `<i data-lucide="users"></i> 동료 참여 중...`;
    alert("가상 동료들의 실시간 응원 참여 시뮬레이터가 가동되었습니다!\n3초 간격으로 동료들이 트리를 살펴보고 하트와 댓글을 보냅니다.");
    
    peerSimInterval = setInterval(runPeerSimulationTick, 3000);
  }
  lucide.createIcons();
}

function runPeerSimulationTick() {
  const keys = Object.keys(treeData.nodes);
  if (keys.length === 0) return;
  
  const randomId = keys[Math.floor(Math.random() * keys.length)];
  const node = treeData.nodes[randomId];
  if (!node) return;
  
  const cardEl = document.getElementById(`card-${randomId}`);
  let rect = { clientX: window.innerWidth / 2, clientY: window.innerHeight / 2 };
  if (cardEl) {
    const r = cardEl.getBoundingClientRect();
    rect.clientX = r.left + r.width / 2;
    rect.clientY = r.top + r.height / 2;
  }
  
  const roll = Math.random();
  const peers = ["민지", "도현", "수진", "지후", "예진", "동현", "유진", "준우", "서연", "하준", "지은", "찬우", "다은"];
  const peerName = peers[Math.floor(Math.random() * peers.length)] + "(동료)";
  
  if (roll < 0.65) {
    node.likes = (node.likes || 0) + 1;
    playSound('like');
    triggerEmojiFountain(rect.clientX, rect.clientY, ["❤️", "💖", "💝", "🔥", "👏"]);
    
    if (currentActiveNodeId === randomId && dom.nodeFeedbackModal.classList.contains("active")) {
      dom.nodeLikesCount.innerText = node.likes;
    }
  } else {
    const commentTemplates = [
      "우와, 엄청 구체적이고 현실성 있는 How네요! 👍",
      "이 부분 계획 저도 꼭 제 과제에 벤치마킹하고 싶습니다. 👏",
      "확실히 효과가 있을 수밖에 없는 훌륭한 플랜이네요!",
      "실천을 위한 도구가 명확해서 실현 가능성이 매우 높아 보입니다. 🔥",
      "인과 관계가 너무 자연스럽고 훌륭한 계층 구조네요.",
      "이대로 실천해서 멋진 성과 내시길 진심으로 응원합니다! 💖",
      "참신한 시선이 돋보이는 훌륭한 생각인 것 같습니다! ✨",
      "이 부분이 로직 트리의 핵심 기둥 역할을 해 주네요!"
    ];
    const text = commentTemplates[Math.floor(Math.random() * commentTemplates.length)];
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    
    const newComment = {
      author: peerName,
      text: text,
      timestamp: timeStr
    };
    
    if (!node.comments) node.comments = [];
    node.comments.push(newComment);
    playSound('like');
    triggerEmojiFountain(rect.clientX, rect.clientY, ["🎉", "👏", "🔥", "✨"]);
    
    if (currentActiveNodeId === randomId && dom.nodeFeedbackModal.classList.contains("active")) {
      dom.nodeCommentsCount.innerText = node.comments.length;
      renderCommentsList(node.comments);
    }
  }
  
  saveDataToStorage();
  renderTree();
  renderTimeline();
}

// 4. 하단 실천 타임라인 대시보드 제어 및 날짜/상태 관리
function toggleTimelineDrawer() {
  dom.timelineDrawer.classList.toggle("active");
  const icon = dom.btnToggleDrawer.querySelector("i");
  if (dom.timelineDrawer.classList.contains("active")) {
    icon.setAttribute("data-lucide", "chevron-down");
  } else {
    icon.setAttribute("data-lucide", "chevron-up");
  }
  lucide.createIcons();
}

function renderTimeline() {
  dom.timelineCardsRow.innerHTML = "";
  
  const keys = Object.keys(treeData.nodes);
  const actionNodes = keys.map(id => treeData.nodes[id]).filter(node => {
    const isL3Finish = node.level === 3 && node.decision === "finish";
    const isL4OrMore = node.level >= 4;
    return isL3Finish || isL4OrMore;
  });
  
  dom.timelineCountBadge.innerText = `${actionNodes.length}개`;
  
  if (actionNodes.length === 0) {
    dom.timelineCardsRow.innerHTML = `<p class="no-timeline-tip">3단계 '마무리' 또는 최종 4~5단계 액션플랜이 생성되면 이곳에 실천 타임라인 카드가 자동으로 추출됩니다.</p>`;
    return;
  }
  
  actionNodes.forEach(node => {
    if (node.startDate === undefined) node.startDate = "";
    if (node.endDate === undefined) node.endDate = "";
    if (node.timelineStatus === undefined) node.timelineStatus = "todo";
    
    const card = document.createElement("div");
    card.className = `timeline-card`;
    if (node.timelineStatus === "doing") {
      card.classList.add("doing-state");
    } else if (node.timelineStatus === "done") {
      card.classList.add("done-state");
    }
    
    card.innerHTML = `
      <div class="timeline-card-header">
        <span>${node.level}단계 액션플랜</span>
        <span style="font-weight:800; color:${node.timelineStatus === 'done' ? 'var(--success)' : node.timelineStatus === 'doing' ? 'var(--warning)' : 'var(--text-light)'}">
          ${node.timelineStatus === 'done' ? '완료' : node.timelineStatus === 'doing' ? '실천 중' : '대기'}
        </span>
      </div>
      <div class="timeline-card-title" title="${escapeHtml(node.text)}">
        ${escapeHtml(node.text)}
      </div>
      <div class="timeline-card-controls">
        <input type="date" class="timeline-date-picker" value="${node.startDate}" onchange="updateTimelineNodeDate('${node.id}', 'start', this.value)" title="시작 예정일">
        <span style="font-size:10px; color:var(--text-light);">~</span>
        <input type="date" class="timeline-date-picker" value="${node.endDate}" onchange="updateTimelineNodeDate('${node.id}', 'end', this.value)" title="종료 예정일">
        <select class="timeline-status-select" onchange="updateTimelineNodeStatus('${node.id}', this.value)">
          <option value="todo" ${node.timelineStatus === 'todo' ? 'selected' : ''}>대기</option>
          <option value="doing" ${node.timelineStatus === 'doing' ? 'selected' : ''}>실천</option>
          <option value="done" ${node.timelineStatus === 'done' ? 'selected' : ''}>완료</option>
        </select>
      </div>
    `;
    dom.timelineCardsRow.appendChild(card);
  });
}

window.updateTimelineNodeDate = function(nodeId, type, val) {
  const node = treeData.nodes[nodeId];
  if (node) {
    if (type === 'start') node.startDate = val;
    else node.endDate = val;
    saveDataToStorage();
    renderTree();
  }
}

window.updateTimelineNodeStatus = function(nodeId, val) {
  const node = treeData.nodes[nodeId];
  if (node) {
    node.timelineStatus = val;
    playSound('finish');
    saveDataToStorage();
    renderTree();
    renderTimeline();
  }
}
