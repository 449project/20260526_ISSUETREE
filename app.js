/**
 * How 이슈트리 작성 과제 템플릿 - 핵심 애플리케이션 스크립트
 */

// --- 1. 초기 기본 상태 데이터 정의 ---
const DEFAULT_TREE_DATA = {
  nodes: {},
  meta: {
    status: "editing", // "editing" | "submitted" (평가자 모드)
    evaluatorName: "",
    studentId: "",
    studentName: "",
    totalScore: "",
    totalComment: ""
  }
};

let treeData = JSON.parse(JSON.stringify(DEFAULT_TREE_DATA));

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
  
  // 모달 - 교수자 피드백
  nodeFeedbackModal: document.getElementById("node-feedback-modal"),
  feedbackStudentText: document.getElementById("feedback-student-text"),
  feedbackCommentInput: document.getElementById("feedback-comment-input"),
  feedbackTagsBox: document.getElementById("feedback-tags-box"),
  btnSaveFeedback: document.getElementById("btn-save-feedback"),
  btnCloseFeedback: document.getElementById("btn-close-feedback"),
  
  // 모달 - 최상위 주제 설정
  rootSetupModal: document.getElementById("root-setup-modal"),
  rootNodeInput: document.getElementById("root-node-input"),
  btnStartTree: document.getElementById("btn-start-tree")
};

// --- 3. 애플리케이션 초기화 및 이벤트 리스너 등록 ---
window.addEventListener("DOMContentLoaded", () => {
  loadDataFromStorage();
  initCanvasPanning();
  setupEventListeners();
  renderTree();
  updateUIState();
  
  // 아이콘 렌더링
  lucide.createIcons();
});

// 데이터 로드
function loadDataFromStorage() {
  const savedData = localStorage.getItem("how_issue_tree_data");
  const savedPan = localStorage.getItem("how_issue_tree_pan");
  
  if (savedData) {
    treeData = JSON.parse(savedData);
    // 혹시 모를 구버전 데이터 호환 조치
    if (!treeData.meta) {
      treeData.meta = JSON.parse(JSON.stringify(DEFAULT_TREE_DATA.meta));
    }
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
    // 노드나 인풋 엘리먼트 클릭 시 드래그 방지
    if (e.target.closest(".node-card") || e.target.closest(".modal") || e.target.closest("aside") || e.target.closest("button")) {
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
    drawConnections(); // 패닝 중에도 실시간으로 선 위치 보정
  });

  window.addEventListener("mouseup", () => {
    if (panState.isDragging) {
      panState.isDragging = false;
      dom.viewport.style.cursor = "grab";
      saveDataToStorage();
    }
  });

  // 휠 줌(Wheel Zoom) 제어 추가 (마우스 휠로 편리하게 확대/축소 가능)
  dom.viewport.addEventListener("wheel", (e) => {
    e.preventDefault();
    const zoomStep = 0.05;
    if (e.deltaY < 0) {
      // 휠 위로 굴림: 줌인
      panState.scale = Math.min(2.0, parseFloat((panState.scale + zoomStep).toFixed(2)));
    } else {
      // 휠 아래로 굴림: 줌아웃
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
  // 처음 세팅 모달 시작 버튼
  dom.btnStartTree.addEventListener("click", initRootNode);
  
  // 모달 닫기
  dom.btnCloseEditor.addEventListener("click", () => closeModal(dom.nodeEditorModal));
  dom.btnCloseFeedback.addEventListener("click", () => closeModal(dom.nodeFeedbackModal));
  
  // 노드 세이브
  dom.btnSaveNode.addEventListener("click", saveNodeText);
  
  // 피드백 세이브
  dom.btnSaveFeedback.addEventListener("click", saveNodeFeedback);
  
  // 피드백 태그 선택 토글 (다중 선택 가능)
  dom.feedbackTagsBox.querySelectorAll(".feedback-tag").forEach(btn => {
    btn.addEventListener("click", () => {
      btn.classList.toggle("active");
    });
  });
  
  // 전체 초기화
  dom.btnReset.addEventListener("click", () => {
    if (confirm("정말로 모든 작성 내용을 삭제하고 처음부터 다시 시작하시겠습니까?\n이 작업은 되돌릴 수 없습니다.")) {
      localStorage.removeItem("how_issue_tree_data");
      treeData = JSON.parse(JSON.stringify(DEFAULT_TREE_DATA));
      updateUIState();
      dom.rootSetupModal.classList.add("active");
      dom.rootNodeInput.value = "";
      renderTree();
    }
  });
  
  // 과제 제출
  dom.btnSubmit.addEventListener("click", submitHomework);
  
  // 다시 학생 수정 모드로 전환
  dom.btnEditMode.addEventListener("click", () => {
    if (confirm("자기 평가를 종료하고 다시 이슈트리를 수정하시겠습니까?")) {
      treeData.meta.status = "editing";
      saveDataToStorage();
      updateUIState();
      renderTree();
    }
  });
  
  // 이미지로 다운로드
  dom.btnDownload.addEventListener("click", downloadTreeImage);
  
  // 트리 센터 정렬
  dom.btnCenter.addEventListener("click", centerTree);
  
  // 종합 평가 저장
  dom.btnSaveEvaluation.addEventListener("click", saveTotalEvaluation);
  
  // 줌인 / 줌아웃 / 줌리셋 이벤트 바인딩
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
      feedback: "",
      tags: []
    }
  };
  
  treeData.meta.status = "editing";
  saveDataToStorage();
  closeModal(dom.rootSetupModal);
  updateUIState();
  renderTree();
  centerTree();
}

// 노드 추가 (Level 1~5 지원)
function addNode(parentId) {
  if (treeData.meta.status === "submitted") return; // 제출된 상태에서는 편집 불가
  
  const parentNode = treeData.nodes[parentId];
  if (!parentNode) return;
  
  // 레벨 3 노드인데 마무리를 선택한 경우 자식 추가 불가
  if (parentNode.level === 3 && parentNode.decision === "finish") {
    alert("3단계에서 '마무리'로 확정한 분기에는 더 이상 하위 단계를 추가할 수 없습니다.");
    return;
  }
  
  const childId = "node-" + Date.now();
  const childLevel = parentNode.level + 1;
  
  const newNode = {
    id: childId,
    text: `어떻게 ${childLevel}단계 수준을 수행할 것인가?`, // 가이드 텍스트
    level: childLevel,
    parentId: parentId,
    children: [],
    decision: childLevel === 3 ? "continue" : "none", // 3단계 노드는 기본값 '계속'으로 생성
    feedback: "",
    tags: []
  };
  
  // 트리 데이터 업데이트
  treeData.nodes[childId] = newNode;
  parentNode.children.push(childId);
  
  saveDataToStorage();
  renderTree();
  
  // 생성 후 바로 텍스트를 고칠 수 있도록 모달 편집 활성화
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
    // 1. 부모의 children 배열에서 제거
    const parentNode = treeData.nodes[node.parentId];
    if (parentNode) {
      parentNode.children = parentNode.children.filter(id => id !== nodeId);
    }
    
    // 2. 재귀적으로 하위 자식들 제거
    recursiveDelete(nodeId);
    
    saveDataToStorage();
    renderTree();
  }
}

// 재귀 삭제 헬퍼 함수
function recursiveDelete(nodeId) {
  const node = treeData.nodes[nodeId];
  if (!node) return;
  
  // 자식 노드가 있으면 그 자식들부터 재귀 삭제
  if (node.children && node.children.length > 0) {
    node.children.forEach(childId => {
      recursiveDelete(childId);
    });
  }
  
  // 자기 자신 삭제
  delete treeData.nodes[nodeId];
}

// --- 5. DOM 렌더링 엔진 ---

function renderTree() {
  dom.columnsContainer.innerHTML = "";
  
  // 루트 노드 ID 확인
  const rootId = Object.keys(treeData.nodes).find(id => treeData.nodes[id].parentId === null);
  
  if (!rootId) {
    // 트리가 비어 있으면 세팅 모달 오픈
    dom.rootSetupModal.classList.add("active");
    return;
  }
  
  // 재귀 템플릿으로 돔 객체 렌더링 수행
  const rootElement = buildTreeNodeDOM(rootId);
  dom.columnsContainer.appendChild(rootElement);
  
  // 레이아웃이 브라우저에 배치된 후 바로 연결선 좌표 계산하여 드로잉
  // DOM이 실제로 화면에 다 그려진 뒤 바운딩 박스 크기를 얻어야 하므로 requestAnimationFrame 활용
  requestAnimationFrame(() => {
    drawConnections();
  });
  
  // 아이콘 리프레시
  lucide.createIcons();
}

// 가로형 트리를 계층적 Flexbox 구조로 렌더링하기 위한 DOM 빌더
function buildTreeNodeDOM(nodeId) {
  const node = treeData.nodes[nodeId];
  if (!node) return null;
  
  const isSubmitted = treeData.meta.status === "submitted";
  
  // 1. Wrapper 컨테이너 생성 (Node Card + Children Container)
  const wrapper = document.createElement("div");
  wrapper.className = "tree-node-wrapper";
  wrapper.setAttribute("data-node-id", nodeId);
  
  // 2. 실제 노드 카드 엘리먼트 조립
  const card = document.createElement("div");
  card.className = `node-card level-${node.level}`;
  card.setAttribute("id", `card-${node.id}`);
  
  // 3단계의 계속/마무리 상태에 따른 스타일
  if (node.level === 3) {
    if (node.decision === "continue") {
      card.classList.add("continue-branch");
    } else if (node.decision === "finish") {
      card.classList.add("finish-branch");
    }
  }
  
  // 교수자 피드백이 존재하면 노란 스티키 뱃지 표시
  if (node.feedback || (node.tags && node.tags.length > 0)) {
    const feedbackBadge = document.createElement("div");
    feedbackBadge.className = "node-feedback-badge";
    feedbackBadge.innerHTML = `<i data-lucide="message-square" style="width:12px;height:12px;"></i>`;
    card.appendChild(feedbackBadge);
  }
  
  // 내부 구조 구성
  let tagsHTML = "";
  if (node.tags && node.tags.length > 0) {
    tagsHTML = `<div class="node-tags-preview">` + 
      node.tags.map(tid => {
        const isPos = tid.startsWith("p");
        const text = getTagName(tid);
        return `<span class="mini-preview-tag ${isPos ? 'positive' : 'negative'}">${text}</span>`;
      }).join("") + `</div>`;
  }

  let levelText = `${node.level}단계 How`;
  if (node.level === 1) levelText = "최상위 How";
  
  let actionBadgeHTML = "";
  if (node.level === 3 && node.decision === "finish") {
    actionBadgeHTML = `<span class="badge badge-finish"><i data-lucide="check" style="width:10px;height:10px;"></i> 마무리</span>`;
  } else if (node.level === 3 && node.decision === "continue") {
    actionBadgeHTML = `<span class="badge badge-continue"><i data-lucide="arrow-right" style="width:10px;height:10px;"></i> 계속</span>`;
  } else if (node.level > 3) {
    actionBadgeHTML = `<span class="badge badge-continue">${node.level}단계</span>`;
  }
  
  card.innerHTML = `
    <span class="node-level-tag">${levelText}</span>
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
  
  // 노드 카드 클릭 리스너 (학생 모드: 편집 / 교수자 모드: 피드백)
  card.addEventListener("click", () => {
    if (isSubmitted) {
      openProfessorFeedback(node.id);
    } else {
      openNodeEditor(node.id);
    }
  });
  
  wrapper.appendChild(card);
  
  // 3. 자식 노드가 있으면 자식들을 담는 컨테이너 생성 및 재귀 호출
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
  
  // 캔버스 스케일 및 패닝을 포함한 돔의 상대 오프셋 기준점 계산
  const canvasRect = dom.canvasInner.getBoundingClientRect();
  
  // 모든 노드 래퍼를 돌면서 부모와 자식 간 연결 정보 획득
  const wrappers = document.querySelectorAll(".tree-node-wrapper");
  
  wrappers.forEach(wrapper => {
    const parentId = wrapper.getAttribute("data-node-id");
    const parentCard = wrapper.querySelector(`#card-${parentId}`);
    if (!parentCard) return;
    
    const childrenContainer = wrapper.querySelector(".children-container");
    if (!childrenContainer) return;
    
    // 자식 노드 카드들을 조회
    const childWrappers = childrenContainer.querySelectorAll(":scope > .tree-node-wrapper");
    childWrappers.forEach(childWrap => {
      const childId = childWrap.getAttribute("data-node-id");
      const childCard = childWrap.querySelector(`#card-${childId}`);
      if (!childCard) return;
      
      // 1. 부모 카드와 자식 카드의 절대 위치
      const parentRect = parentCard.getBoundingClientRect();
      const childRect = childCard.getBoundingClientRect();
      
      // 2. 캔버스 상대 좌표로 변환 및 줌 스케일(Scale) 역보정 적용
      const x1 = (parentRect.right - canvasRect.left) / panState.scale;
      const y1 = ((parentRect.top + parentRect.height / 2) - canvasRect.top) / panState.scale;
      
      const x2 = (childRect.left - canvasRect.left) / panState.scale;
      const y2 = ((childRect.top + childRect.height / 2) - canvasRect.top) / panState.scale;
      
      // 3. Bezier Curve 패스 생성
      // M x1 y1 C (x1+x2)/2 y1, (x1+x2)/2 y2, x2 y2
      const controlX = (x1 + x2) / 2;
      const pathData = `M ${x1} ${y1} C ${controlX} ${y1}, ${controlX} ${y2}, ${x2} ${y2}`;
      
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", pathData);
      
      // 최종 마무리 마감된 노드로 가는 연결선은 실선 스타일링 적용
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

// 특정 노드에 연결된 상위 분기가 최종 마무리로 세팅되어 있는지 확인
function isBranchFinished(parentId) {
  if (!parentId) return false;
  const parent = treeData.nodes[parentId];
  if (!parent) return false;
  if (parent.level === 3 && parent.decision === "finish") return true;
  return isBranchFinished(parent.parentId);
}

// 윈도우 크기 변경 시 연결선 실시간 리드로우
window.addEventListener("resize", drawConnections);

// --- 7. 노드 텍스트 편집 모달 (학생 모드) ---
function openNodeEditor(nodeId) {
  if (treeData.meta.status === "submitted") return;
  
  currentActiveNodeId = nodeId;
  const node = treeData.nodes[nodeId];
  if (!node) return;
  
  dom.editorTitle.innerText = `${node.level}단계 How 텍스트 편집`;
  dom.nodeTextInput.value = node.text;
  
  // 3단계 노드인 경우에만 분기 결정 라디오 버튼 출력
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
    
    // 3단계일 경우 라디오 옵션 선택사항도 갱신
    if (node.level === 3) {
      const selectedOption = dom.nodeEditorModal.querySelector('input[name="level3-option"]:checked').value;
      
      // 만약 '마무리'로 바꿨는데 기존에 달아두었던 자식 노드들이 존재한다면 삭제 확인
      if (selectedOption === "finish" && node.children.length > 0) {
        if (confirm("마무리 모드로 전환 시, 이미 작성했던 하위 4단계 이후의 모든 내용이 영구 삭제됩니다. 진행하시겠습니까?")) {
          node.children.forEach(childId => {
            recursiveDelete(childId);
          });
          node.children = [];
        } else {
          // 취소하면 라디오 버튼을 다시 '계속'으로 돌리고 로직 중단
          dom.nodeEditorModal.querySelector('input[name="level3-option"][value="continue"]').checked = true;
          return;
        }
      }
      
      node.decision = selectedOption;
    }
    
    saveDataToStorage();
    renderTree();
  }
  
  closeModal(dom.nodeEditorModal);
}

// --- 8. 교수자 피드백 및 태그 모달 (교수자 모드) ---
function openProfessorFeedback(nodeId) {
  currentActiveNodeId = nodeId;
  const node = treeData.nodes[nodeId];
  if (!node) return;
  
  dom.feedbackStudentText.innerText = node.text;
  dom.feedbackCommentInput.value = node.feedback || "";
  
  // 태그 초기화 및 복구
  dom.feedbackTagsBox.querySelectorAll(".feedback-tag").forEach(btn => {
    const tagId = btn.getAttribute("data-tag-id");
    if (node.tags && node.tags.includes(tagId)) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });
  
  openModal(dom.nodeFeedbackModal);
  dom.feedbackCommentInput.focus();
}

function saveNodeFeedback() {
  if (!currentActiveNodeId) return;
  
  const node = treeData.nodes[currentActiveNodeId];
  if (node) {
    node.feedback = dom.feedbackCommentInput.value.trim();
    
    // 선택된 태그들만 수집
    const activeTags = [];
    dom.feedbackTagsBox.querySelectorAll(".feedback-tag.active").forEach(btn => {
      activeTags.push(btn.getAttribute("data-tag-id"));
    });
    node.tags = activeTags;
    
    saveDataToStorage();
    renderTree();
  }
  
  closeModal(dom.nodeFeedbackModal);
}

// 태그 ID로 텍스트 명칭 반환 (긍정 3종, 부정 3종)
function getTagName(tagId) {
  const names = {
    "p1": "👍 논리정합 우수",
    "p2": "🎯 구체성 탁월",
    "p3": "✨ 참신한 접근",
    "n1": "🔍 논거 보완 필요",
    "n2": "💡 구체화 권장",
    "n3": "⚠️ 인과 불명확"
  };
  return names[tagId] || tagId;
}

// --- 9. 과제 제출 및 모드 제어 ---
function submitHomework() {
  // 트리가 하나도 없으면 제출 불가
  if (Object.keys(treeData.nodes).length === 0) {
    alert("작성된 이슈트리가 없습니다. 먼저 핵심 질문을 생성해 주세요.");
    return;
  }
  
  if (confirm("과제를 최종 제출하고 자기 평가로 전환하시겠습니까?\n제출한 이후에는 더 이상 트리를 편집할 수 없으며, 학생 자기 평가 모드로 전환됩니다.")) {
    treeData.meta.status = "submitted";
    saveDataToStorage();
    updateUIState();
    renderTree();
    
    // 멋진 폭죽 효과 실행으로 성취감 제공!
    triggerCelebration();
  }
}

// Confetti 축하 효과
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
    // confetti API 호출
    confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } }));
    confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } }));
  }, 250);
}

// 상태에 따라 헤더 배지, 사이드바, 사용 제한 스타일 및 클래스 동적 바인딩
function updateUIState() {
  const isSubmitted = treeData.meta.status === "submitted";
  
  if (isSubmitted) {
    // 학생 자기 평가 모드
    dom.appModeBadge.className = "mode-badge professor";
    dom.appModeBadge.innerHTML = `<i data-lucide="award"></i> 학생 자기 평가 모드`;
    
    // 버튼 상태 제어
    dom.btnSubmit.classList.add("hidden");
    dom.btnReset.classList.add("hidden");
    dom.btnEditMode.classList.remove("hidden");
    
    // 자기 평가 사이드바 로드 및 오픈
    dom.sidebar.classList.add("active");
    dom.studentId.value = treeData.meta.studentId || "";
    dom.studentName.value = treeData.meta.studentName || "";
    dom.totalScore.value = treeData.meta.totalScore || "";
    dom.totalComment.value = treeData.meta.totalComment || "";
    
    // 캔버스에 수정 불가 스타일 주입
    dom.canvasInner.classList.add("submitted-readonly-canvas");
  } else {
    // 학생 편집 모드
    dom.appModeBadge.className = "mode-badge student";
    dom.appModeBadge.innerHTML = `<i data-lucide="pen-tool"></i> 학생 작성 모드`;
    
    dom.btnSubmit.classList.remove("hidden");
    dom.btnReset.classList.remove("hidden");
    dom.btnEditMode.classList.add("hidden");
    
    dom.sidebar.classList.remove("active");
    
    dom.canvasInner.classList.remove("submitted-readonly-canvas");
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

  // 1. 자기평가 상태일 경우 트리 맨 오른쪽에 평가 리포트 요약 카드를 임시 생성/배합
  if (isSubmitted) {
    tempEvalCard = document.createElement("div");
    tempEvalCard.className = "self-eval-summary-card";
    tempEvalCard.id = "temp-self-eval-card";
    
    const studentId = treeData.meta.studentId || "학번 미입력";
    const studentName = treeData.meta.studentName || "이름 미입력";
    const evalScore = treeData.meta.totalScore || "미지정";
    const evalComment = treeData.meta.totalComment || "작성된 총평이 없습니다.";
    
    tempEvalCard.innerHTML = `
      <h2><i data-lucide="award" style="width:18px;height:18px;stroke:#10b981;"></i> 자기 평가 성찰 리포트</h2>
      <div class="self-eval-meta-row" style="flex-direction: column; gap: 6px; align-items: flex-start;">
        <span><strong>학번:</strong> ${escapeHtml(studentId)}</span>
        <span><strong>이름:</strong> ${escapeHtml(studentName)}</span>
        <span class="self-eval-score-badge" style="margin-top: 4px;">${escapeHtml(evalScore)}</span>
      </div>
      <div class="form-group" style="gap: 4px; margin-top: 8px; width: 100%;">
        <label style="font-size:11px;font-weight:700;color:var(--text-muted);">자기 성찰 총평</label>
        <div class="self-eval-comment-box" style="width: 100%;">${escapeHtml(evalComment)}</div>
      </div>
    `;
    
    // 트리 렌더링 영역인 ColumnsContainer 바로 하위 자식으로 붙이면 가로 방향 끝에 놓임
    dom.columnsContainer.appendChild(tempEvalCard);
    
    // 임시 카드의 아이콘 렌더링 수행
    lucide.createIcons();
  }

  // 2. html2canvas가 짤리지 않게 실제 트리가 퍼져있는 크기(Bounding Box)를 계산합니다.
  const nodes = dom.canvasInner.querySelectorAll(".node-card");
  if (nodes.length === 0) {
    alert("저장할 트리가 존재하지 않습니다.");
    if (tempEvalCard) tempEvalCard.remove();
    return;
  }
  
  // 캔버스 내부 트리가 차지하는 경계상자(Min/Max좌표) 계산
  const canvasRect = dom.canvasInner.getBoundingClientRect();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  
  // 모든 노드 카드를 영역 계산에 추가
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
  
  // 임시 자기평가 카드도 캡처 바운더리에 포함시킴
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
  
  // 여백 부여
  const padding = 60;
  const targetX = minX - padding;
  const targetY = minY - padding;
  const targetWidth = (maxX - minX) + (padding * 2);
  const targetHeight = (maxY - minY) + (padding * 2);
  
  // 3. html2canvas 옵션 세팅 및 전체 캡처 수행
  html2canvas(dom.canvasInner, {
    useCORS: true,
    allowTaint: true,
    scale: 2, // 고해상도 2배 확대 저장
    backgroundColor: "#f8fafc", // 기본 캔버스 배경색과 일치시킴
    x: targetX,
    y: targetY,
    width: targetWidth,
    height: targetHeight,
    logging: false
  }).then(canvas => {
    // 4. 가상 앵커를 활용해 브라우저 이미지 파일 다운로드 트리거
    const imgData = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    
    // 파일명 세팅 (루트 텍스트 일부 차용)
    const rootId = Object.keys(treeData.nodes).find(id => treeData.nodes[id].parentId === null);
    const rootNode = treeData.nodes[rootId];
    const rawName = rootNode ? rootNode.text.slice(0, 15) : "issue_tree";
    const fileName = `HOW_이슈트리_${rawName.replace(/[\s\?\/\\\:\*\?\"<>\|]/g, "_")}.png`;
    
    link.href = imgData;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    // 캡처 완료 후 임시 카드 파괴 제거
    if (tempEvalCard) {
      tempEvalCard.remove();
      drawConnections(); // 혹시 모를 선 깨짐 방지 재 드로잉
    }
  }).catch(err => {
    console.error("이미지 캡처 오류:", err);
    alert("이미지 저장 중 오류가 발생했습니다. 브라우저 콘솔을 확인해 주세요.");
    // 에러 시에도 카드 파괴 제거
    if (tempEvalCard) {
      tempEvalCard.remove();
      drawConnections();
    }
  });
}

// --- 11. 화면 제어 및 편의 유틸리티 ---

// 트리 중심으로 뷰포트 스크롤 정렬
function centerTree() {
  const rootId = Object.keys(treeData.nodes).find(id => treeData.nodes[id].parentId === null);
  if (!rootId) return;
  
  const rootCard = document.getElementById(`card-${rootId}`);
  if (!rootCard) return;
  
  const viewportWidth = dom.viewport.clientWidth;
  const viewportHeight = dom.viewport.clientHeight;
  
  // 루트 카드의 상대 좌표 획득
  const rootRect = rootCard.getBoundingClientRect();
  const canvasRect = dom.canvasInner.getBoundingClientRect();
  
  // 루트 카드가 캔버스 내 몇 픽셀 위치에 있는지 계산
  const localRootX = rootRect.left - canvasRect.left;
  const localRootY = rootRect.top - canvasRect.top;
  
  // 뷰포트 중간에 배치하기 위한 translate 좌표 계산
  panState.translateX = (viewportWidth / 4) - localRootX; // 약간 왼쪽에 배치하여 우측 확장이 용이하게 함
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
