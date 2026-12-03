// 宣告 Three.js 的場景、透視攝影機與 WebGL 渲染器變數
let scene, camera, renderer;

// 宣告攝影機觀察的目標中心點
let target = new THREE.Vector3(0, 1.5, 2);

// 宣告控制縮放距離的 viewSize 變數，初始值設為 62 以容納新小島與小鎮全景
let viewSize = 62;

// 宣告攝影機水平旋轉方位角（45 度，位於右上方）
let camYaw = Math.PI / 4;

// 宣告攝影機垂直俯視仰角（45 度，從右上方 45 度往下看）
let camPitch = Math.PI / 4;

// 宣告記錄滑鼠左鍵是否正在按下的布林值
let isDragging = false;

// 宣告記錄此次按住滑鼠是否已經發生明顯拖曳位移
let hasDragged = false;

// 宣告記錄上一幀滑鼠 X 與 Y 座標的變數
let prevMouseX = 0;
let prevMouseY = 0;

// 宣告記錄滑鼠按下瞬間座標的變數，用來區分「點擊移動」與「拖曳旋轉」
let pressStartX = 0;
let pressStartY = 0;

// 宣告遊戲是否已開始（開局先讓玩家設定暱稱與外觀）
let gameStarted = false;

// 宣告射線投射器與正規化滑鼠座標向量，用於滑鼠點擊 3D 場景與集章點
let raycaster = new THREE.Raycaster();
let pointerNDC = new THREE.Vector2();

// 宣告畫面提示訊息文字與剩餘顯示秒數
let statusToastText = '';
let statusToastTimer = 0;

// 宣告作答結果符號（打勾 ✓ 或打叉 ✗）與顯示計時器
let answerMarkText = '';
let answerMarkColor = null;
let answerMarkTimer = 0;

// 宣告目前開啟中的猜謎集章點物件（null 代表未開啟題目）
let activeQuizSpot = null;

// 宣告玩家走到指定集章點後要自動開啟的猜謎點
let pendingQuizSpot = null;

// p5.js 初始化函式
function setup() {
  // 建立全螢幕 p5 畫布，用來繪製玩家暱稱、集章圓圈與左上角進度
  let cnv = createCanvas(windowWidth, windowHeight);
  // 固定畫布在左上角
  cnv.position(0, 0);
  // 將 p5 畫布疊在 Three.js 之上，但設為不攔截滑鼠事件
  cnv.style('position', 'fixed');
  cnv.style('top', '0');
  cnv.style('left', '0');
  cnv.style('pointer-events', 'none');
  cnv.style('z-index', '5');

  // 檢查 THREE 是否已正確載入
  if (typeof THREE === 'undefined') {
    console.error('找不到 THREE 物件，請檢查 index.html 是否正確載入 three.min.js');
    return;
  }

  // 初始化 Three.js 3D 場景
  scene = new THREE.Scene();

  // 初始化透視攝影機
  camera = new THREE.PerspectiveCamera(35, windowWidth / windowHeight, 0.1, 1000);

  // 初始化 WebGL 渲染器並開啟反鋸齒與柔和陰影
  renderer = new THREE.WebGLRenderer({ antialias: true });
  // 設定渲染器尺寸為整個視窗
  renderer.setSize(windowWidth, windowHeight);
  // 設定裝置像素比
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  // 開啟陰影功能
  renderer.shadowMap.enabled = true;
  // 設定柔和陰影類型
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 將 Three.js 畫布固定在背景層
  renderer.domElement.style.position = 'fixed';
  renderer.domElement.style.top = '0';
  renderer.domElement.style.left = '0';
  renderer.domElement.style.zIndex = '0';
  // 加入網頁 body
  document.body.appendChild(renderer.domElement);

  // 呼叫 scene.js 建立場景、小鎮設施、彩蛋與 5 個集章猜謎點
  buildScene(scene);

  // 建立開局玩家自訂面板與猜謎彈窗 DOM
  createPlayerSetupUI();
  createQuizModalUI();

  // 初始更新一次攝影機位置
  updateCamera();
}

// 建立開局設定面板 DOM 元素與互動事件
function createPlayerSetupUI() {
  // 建立遮罩層容器
  const overlay = document.createElement('div');
  // 設定遮罩層 ID
  overlay.id = 'player-setup-overlay';
  // 設定遮罩層樣式
  overlay.style.cssText = [
    'position: fixed',
    'inset: 0',
    'background: rgba(15, 23, 42, 0.45)',
    'backdrop-filter: blur(4px)',
    'display: flex',
    'align-items: center',
    'justify-content: center',
    'z-index: 20',
    'font-family: sans-serif'
  ].join(';');

  // 建立設定卡片容器
  const card = document.createElement('div');
  // 設定卡片樣式
  card.style.cssText = [
    'background: #ffffff',
    'color: #0f172a',
    'width: 340px',
    'max-width: 92vw',
    'border-radius: 16px',
    'padding: 22px 24px',
    'box-shadow: 0 20px 45px rgba(0, 0, 0, 0.25)',
    'display: flex',
    'flex-direction: column',
    'gap: 14px'
  ].join(';');

  // 填入設定表單內容
  card.innerHTML = `
    <h2 style="margin:0;font-size:20px;text-align:center;">建立你的冒險角色</h2>
    <label style="display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:600;">
      玩家暱稱
      <input id="cfg-nickname" type="text" maxlength="12" value="小新旅人" placeholder="請輸入暱稱"
        style="padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;" />
    </label>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
      <label style="display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:600;">
        上衣顏色
        <input id="cfg-shirt" type="color" value="#ef4444"
          style="width:100%;height:36px;border:none;background:none;cursor:pointer;" />
      </label>
      <label style="display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:600;">
        頭髮顏色
        <input id="cfg-hair" type="color" value="#1e293b"
          style="width:100%;height:36px;border:none;background:none;cursor:pointer;" />
      </label>
    </div>
    <label style="display:flex;align-items:center;gap:8px;font-size:14px;cursor:pointer;">
      <input id="cfg-hat" type="checkbox" checked />
      戴帽子
    </label>
    <label style="display:flex;align-items:center;gap:8px;font-size:14px;cursor:pointer;">
      <input id="cfg-backpack" type="checkbox" checked />
      背背包
    </label>
    <label style="display:flex;align-items:center;gap:8px;font-size:14px;cursor:pointer;">
      <input id="cfg-pet" type="checkbox" checked />
      帶著小寵物
    </label>
    <button id="cfg-start-btn" type="button"
      style="margin-top:4px;padding:10px 14px;border:none;border-radius:10px;background:#2563eb;color:#fff;font-size:15px;font-weight:700;cursor:pointer;">
      開始遊戲
    </button>
  `;

  // 將卡片放入遮罩層並加入 body
  overlay.appendChild(card);
  document.body.appendChild(overlay);

  // 綁定「開始遊戲」按鈕點擊事件
  document.getElementById('cfg-start-btn').addEventListener('click', () => {
    // 讀取暱稱輸入框並去除前後空白，若為空則用預設名稱
    const nickInput = document.getElementById('cfg-nickname').value.trim();
    const nickname = nickInput || '小新旅人';
    // 讀取上衣與頭髮色碼字串並轉為數字十六進位
    const shirtHex = parseInt(document.getElementById('cfg-shirt').value.slice(1), 16);
    const hairHex = parseInt(document.getElementById('cfg-hair').value.slice(1), 16);
    // 讀取三個勾選框狀態
    const hasHat = document.getElementById('cfg-hat').checked;
    const hasBackpack = document.getElementById('cfg-backpack').checked;
    const hasPet = document.getElementById('cfg-pet').checked;

    // 呼叫 scene.js 建立玩家角色
    spawnPlayer(scene, {
      nickname: nickname,
      shirtColor: shirtHex,
      hairColor: hairHex,
      hasHat: hasHat,
      hatColor: 0xfacc15,
      hasBackpack: hasBackpack,
      backpackColor: 0xf97316,
      hasPet: hasPet,
      petColor: 0xf8fafc
    });

    // 標記遊戲已開始並移除設定遮罩
    gameStarted = true;
    overlay.remove();
    // 顯示操作提示訊息
    showToast('先走到橘色集章點附近才能作答猜謎；點擊地面可移動角色！');
  });
}

// 建立四選一猜謎集章視窗 DOM
function createQuizModalUI() {
  // 建立猜謎視窗容器
  const modal = document.createElement('div');
  // 設定猜謎視窗 ID
  modal.id = 'quiz-modal-overlay';
  // 預設隱藏，玩家走到集章點附近後才顯示
  modal.style.cssText = [
    'position: fixed',
    'inset: 0',
    'background: rgba(15, 23, 42, 0.45)',
    'display: none',
    'align-items: center',
    'justify-content: center',
    'z-index: 25',
    'font-family: sans-serif'
  ].join(';');

  // 建立猜謎卡片
  const box = document.createElement('div');
  box.style.cssText = [
    'background: #fff7ed',
    'border: 3px solid #f97316',
    'color: #1e293b',
    'width: 390px',
    'max-width: 92vw',
    'border-radius: 16px',
    'padding: 20px',
    'box-shadow: 0 18px 40px rgba(0, 0, 0, 0.25)',
    'display: flex',
    'flex-direction: column',
    'gap: 12px'
  ].join(';');

  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <span id="quiz-spot-title" style="font-weight:700;color:#ea580c;font-size:15px;">集章猜謎</span>
      <button id="quiz-close-btn" type="button"
        style="border:none;background:#e2e8f0;color:#334155;border-radius:8px;padding:4px 10px;cursor:pointer;font-weight:600;">關閉</button>
    </div>
    <p id="quiz-question-text" style="margin:0;font-size:16px;font-weight:700;line-height:1.5;"></p>
    <div id="quiz-options-list" style="display:flex;flex-direction:column;gap:8px;"></div>
  `;

  modal.appendChild(box);
  document.body.appendChild(modal);

  // 綁定關閉按鈕事件
  document.getElementById('quiz-close-btn').addEventListener('click', closeQuizModal);
}

// 開啟指定集章點的猜謎題目視窗
function openQuizModal(spot) {
  // 若猜謎視窗已開啟同一題則不重複開啟
  if (activeQuizSpot && activeQuizSpot.id === spot.id) return;
  // 記錄目前正在作答的集章點
  activeQuizSpot = spot;
  pendingQuizSpot = null;

  // 取得視窗元素
  const modal = document.getElementById('quiz-modal-overlay');
  const titleEl = document.getElementById('quiz-spot-title');
  const qEl = document.getElementById('quiz-question-text');
  const optListEl = document.getElementById('quiz-options-list');

  // 更新標題與題目文字
  titleEl.textContent = `集章點 #${spot.id} - ${spot.name}（${spot.solved ? '已蓋章' : '待挑戰'}）`;
  qEl.textContent = spot.question;
  // 清空先前選項按鈕
  optListEl.innerHTML = '';

  // 逐一產生四個選項按鈕
  spot.options.forEach((optText, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = `${['A', 'B', 'C', 'D'][idx]}. ${optText}`;
    btn.style.cssText = [
      'text-align: left',
      'padding: 10px 12px',
      'border-radius: 10px',
      'border: 1.5px solid #fdba74',
      'background: #ffffff',
      'color: #0f172a',
      'font-size: 14px',
      'font-weight: 600',
      'cursor: pointer'
    ].join(';');

    // 點擊選項判斷對錯
    btn.addEventListener('click', () => {
      if (idx === spot.answerIndex) {
        // 答對：標記為已答對並畫上實心橘色圓圈
        if (!spot.solved) {
          spot.solved = true;
        }
        answerMarkText = '✓';
        answerMarkColor = color(22, 163, 74);
        answerMarkTimer = 1.6;
        showToast(`答對了！「${spot.name}」蓋上實心橘色印章！`);
        closeQuizModal();
      } else {
        // 答錯：顯示打叉符號
        answerMarkText = '✗';
        answerMarkColor = color(220, 38, 38);
        answerMarkTimer = 1.6;
        showToast('答錯囉！再想一想，重新選一個選項吧！');
      }
    });

    optListEl.appendChild(btn);
  });

  // 顯示猜謎視窗
  modal.style.display = 'flex';
}

// 關閉猜謎視窗
function closeQuizModal() {
  activeQuizSpot = null;
  const modal = document.getElementById('quiz-modal-overlay');
  if (modal) modal.style.display = 'none';
}

// 顯示短暫畫面提示文字的輔助函式
function showToast(msg) {
  statusToastText = msg;
  statusToastTimer = 3.0;
}

// 檢查玩家是否已走到指定集章點附近，若已走到則自動跳出猜謎題目
function checkPendingQuizArrival() {
  if (!pendingQuizSpot || activeQuizSpot) return;
  if (typeof playerState === 'undefined' || !playerState || !playerState.mesh) return;

  const dist = Math.hypot(
    playerState.mesh.position.x - pendingQuizSpot.x,
    playerState.mesh.position.z - pendingQuizSpot.z
  );

  // 玩家進入集章點半徑 2.3 單位內即視為抵達該集章點
  if (dist <= 2.3) {
    const arrivedSpot = pendingQuizSpot;
    playerState.targetPos = null;
    openQuizModal(arrivedSpot);
  }
}

// p5.js 主繪圖迴圈
function draw() {
  // 清空上一幀的 2D 覆蓋畫布
  clear();

  // 若尚未建立渲染器則略過
  if (!renderer || !scene || !camera) return;

  // 取得經過秒數
  let elapsedTime = millis() * 0.001;
  // 計算每幀時間差（秒）
  let dt = Math.min(deltaTime * 0.001 || 0.016, 0.05);

  // 更新場景內路人、腳踏車騎士與玩家角色
  updateScene(elapsedTime, dt);

  // 檢查玩家是否已走到目標集章點
  checkPendingQuizArrival();

  // 更新攝影機視角與位置
  updateCamera();

  // 渲染 3D 畫面
  renderer.render(scene, camera);

  // 遊戲開始後繪製 5 個集章圓圈、左上角打勾進度與暱稱標籤
  if (gameStarted) {
    drawQuizStampCircles();
    drawTopLeftQuizProgress();

    if (typeof playerState !== 'undefined' && playerState && playerState.mesh) {
      drawPlayerNameTag(playerState);
    }

    // 繪製答對打勾或答錯打叉大符號
    if (answerMarkTimer > 0 && answerMarkText) {
      answerMarkTimer -= dt;
      push();
      textSize(64);
      textStyle(BOLD);
      textAlign(CENTER, CENTER);
      fill(answerMarkColor || color(22, 163, 74));
      stroke(255);
      strokeWeight(5);
      text(answerMarkText, width / 2, height * 0.22);
      pop();
    }
  }

  // 若有提示訊息則在下方提示列顯示並倒數計時
  if (statusToastTimer > 0) {
    statusToastTimer -= dt;
    push();
    textSize(14);
    const boxW = textWidth(statusToastText) + 28;
    fill(15, 23, 42, 200);
    noStroke();
    rect(16, height - 52, boxW, 34, 8);
    fill(255);
    textAlign(LEFT, CENTER);
    text(statusToastText, 30, height - 35);
    pop();
  }
}

// 在地圖 5 個集章點位置投影繪製「空心橘色圓圈（未答對）」或「實心橘色圓圈（答對）」
function drawQuizStampCircles() {
  if (typeof quizSpotsData === 'undefined' || !Array.isArray(quizSpotsData)) return;

  quizSpotsData.forEach(spot => {
    const worldPos = new THREE.Vector3(spot.x, 1.56, spot.z);
    const projected = worldPos.clone().project(camera);
    if (projected.z > 1) return;

    const sx = (projected.x * 0.5 + 0.5) * width;
    const sy = (-projected.y * 0.5 + 0.5) * height;
    const r = 13;

    push();
    stroke(249, 115, 22); // 橘色邊框
    strokeWeight(3.5);
    if (spot.solved) {
      // 答對：畫實心橘色圓圈
      fill(249, 115, 22);
    } else {
      // 原本：畫空心橘色圓圈
      noFill();
    }
    ellipse(sx, sy, r * 2, r * 2);

    // 標示集章點編號
    noStroke();
    fill(spot.solved ? 255 : color(194, 65, 12));
    textSize(11);
    textStyle(BOLD);
    textAlign(CENTER, CENTER);
    text(String(spot.id), sx, sy + 0.5);
    pop();
  });
}

// 在左上角顯示答對打勾進度，全部 5 題答對時顯示完成訊息
function drawTopLeftQuizProgress() {
  if (typeof quizSpotsData === 'undefined' || !Array.isArray(quizSpotsData)) return;

  const solvedCount = quizSpotsData.filter(s => s.solved).length;
  const totalCount = quizSpotsData.length;
  const allDone = solvedCount === totalCount;

  push();
  fill(255, 255, 255, 235);
  stroke(249, 115, 22);
  strokeWeight(2);
  rect(16, 16, allDone ? 275 : 225, allDone ? 68 : 44, 12);

  noStroke();
  fill(15, 23, 42);
  textSize(14);
  textStyle(BOLD);
  textAlign(LEFT, CENTER);

  let marks = '';
  for (let i = 0; i < totalCount; i++) {
    marks += quizSpotsData[i].solved ? '✓ ' : '○ ';
  }
  text(`集章進度 ${solvedCount}/${totalCount}：${marks}`, 28, 38);

  if (allDone) {
    fill(22, 163, 74);
    textSize(13);
    text('🎉 恭喜全部 5 題猜謎答對，集章完成！', 28, 62);
  }
  pop();
}

// 將玩家頭頂 3D 座標投影到 2D 螢幕並畫出暱稱牌
function drawPlayerNameTag(pState) {
  const topWorldPos = new THREE.Vector3(
    pState.mesh.position.x,
    pState.mesh.position.y + 2.25,
    pState.mesh.position.z
  );
  topWorldPos.project(camera);

  if (topWorldPos.z > 1) return;

  const sx = (topWorldPos.x * 0.5 + 0.5) * width;
  const sy = (-topWorldPos.y * 0.5 + 0.5) * height;

  push();
  textSize(14);
  textStyle(BOLD);
  const labelW = textWidth(pState.nickname) + 18;
  const labelH = 24;

  fill(15, 23, 42, 200);
  noStroke();
  rectMode(CENTER);
  rect(sx, sy, labelW, labelH, 12);

  fill(255);
  textAlign(CENTER, CENTER);
  text(pState.nickname, sx, sy + 1);
  pop();
}

// 更新攝影機視角、縮放與旋轉位置
function updateCamera() {
  // 限制滑鼠 Y 範圍在 0 到 height 之間
  let clampedY = Math.max(0, Math.min(height, mouseY || 0));
  // 滑鼠游標上下移動時，讓攝影機視角由 50 度到 20 度變化
  let currentFov = THREE.MathUtils.mapLinear(clampedY, 0, height || 1, 50, 20);
  // 設定攝影機 FOV
  camera.fov = currentFov;
  // 更新投影矩陣
  camera.updateProjectionMatrix();

  // 視角轉為弧度
  let fovRad = THREE.MathUtils.degToRad(camera.fov);
  // 依 viewSize 計算攝影機距離
  let distance = viewSize / (2 * Math.tan(fovRad / 2));

  // 計算球座標偏移量
  let offsetX = distance * Math.cos(camPitch) * Math.sin(camYaw);
  let offsetY = distance * Math.sin(camPitch);
  let offsetZ = distance * Math.cos(camPitch) * Math.cos(camYaw);

  // 設定攝影機位置
  camera.position.set(
    target.x + offsetX,
    target.y + offsetY,
    target.z + offsetZ
  );

  // 看向目標中心點
  camera.lookAt(target);
}

// 點擊集章點時，先讓玩家走過去；若已在集章點附近才開啟猜謎題目
function handlePlayerClickMove(clickX, clickY) {
  if (!gameStarted) return;

  if (typeof quizSpotsData !== 'undefined' && Array.isArray(quizSpotsData)) {
    for (let i = 0; i < quizSpotsData.length; i++) {
      const spot = quizSpotsData[i];
      const worldPos = new THREE.Vector3(spot.x, 1.56, spot.z).project(camera);
      if (worldPos.z <= 1) {
        const sx = (worldPos.x * 0.5 + 0.5) * width;
        const sy = (-worldPos.y * 0.5 + 0.5) * height;
        if (Math.hypot(clickX - sx, clickY - sy) <= 20) {
          if (typeof playerState !== 'undefined' && playerState && playerState.mesh) {
            const dist = Math.hypot(
              playerState.mesh.position.x - spot.x,
              playerState.mesh.position.z - spot.z
            );
            // 若玩家已在集章點附近（2.3 單位內），直接開啟猜謎題目
            if (dist <= 2.3) {
              openQuizModal(spot);
              return;
            }
            // 否則讓玩家先走到該集章點，抵達後自動出題
            const moveRes = setPlayerMoveTarget(spot.x, spot.z);
            if (moveRes.ok) {
              pendingQuizSpot = spot;
              showToast(`正在前往集章點 #${spot.id}（${spot.name}），抵達後即可猜謎！`);
            } else {
              showToast('請先走近該集章點附近才能進行猜謎！');
            }
          }
          return;
        }
      }
    }
  }

  // 若點擊一般地面，取消先前排隊中的集章點目標
  pendingQuizSpot = null;

  if (typeof setPlayerMoveTarget !== 'function') return;

  // 將螢幕座標轉為 Three.js 射線所需的 -1 到 +1 範圍
  pointerNDC.x = (clickX / windowWidth) * 2 - 1;
  pointerNDC.y = -(clickY / windowHeight) * 2 + 1;

  // 從攝影機往點擊方向射出射線
  raycaster.setFromCamera(pointerNDC, camera);

  // 計算射線與平台頂面高度（Y = 1.5）的交點
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.5);
  const hitPoint = new THREE.Vector3();
  const intersected = raycaster.ray.intersectPlane(groundPlane, hitPoint);

  // 若有交點，呼叫 scene.js 驗證是否為可走區域（平台或橋面，非水面）
  if (intersected) {
    const result = setPlayerMoveTarget(hitPoint.x, hitPoint.z);
    if (!result.ok && result.reason) {
      showToast(result.reason);
    }
  }
}

// p5.js 滑鼠按下事件偵測函式
function mousePressed() {
  if (!gameStarted || activeQuizSpot) return;

  if (mouseButton === LEFT) {
    isDragging = true;
    hasDragged = false;
    prevMouseX = mouseX;
    prevMouseY = mouseY;
    pressStartX = mouseX;
    pressStartY = mouseY;
  }
}

// p5.js 滑鼠拖曳事件偵測函式
function mouseDragged() {
  if (!gameStarted || activeQuizSpot) return;

  if (isDragging) {
    let deltaX = mouseX - prevMouseX;
    let deltaY = mouseY - prevMouseY;

    if (Math.hypot(mouseX - pressStartX, mouseY - pressStartY) > 5) {
      hasDragged = true;
    }

    camYaw -= deltaX * 0.008;
    camPitch += deltaY * 0.008;

    let minPitch = THREE.MathUtils.degToRad(15);
    let maxPitch = THREE.MathUtils.degToRad(85);
    camPitch = Math.max(minPitch, Math.min(maxPitch, camPitch));

    prevMouseX = mouseX;
    prevMouseY = mouseY;
  }
}

// p5.js 滑鼠放開事件偵測函式
function mouseReleased() {
  if (!gameStarted || activeQuizSpot) return;

  if (isDragging && mouseButton === LEFT && !hasDragged) {
    handlePlayerClickMove(mouseX, mouseY);
  }

  isDragging = false;
  hasDragged = false;
}

// p5.js 滑鼠滾輪事件，調整 viewSize 縮放
function mouseWheel(event) {
  if (!gameStarted || activeQuizSpot) return true;

  viewSize += event.delta * 0.03;
  viewSize = Math.max(20, Math.min(135, viewSize));
  return false;
}

// p5.js 視窗大小改變事件
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  if (camera && renderer) {
    camera.aspect = windowWidth / windowHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(windowWidth, windowHeight);
  }
}