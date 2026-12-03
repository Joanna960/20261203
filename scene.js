// 建立全域陣列，用來存放所有在多點路徑間移動的路人與騎腳踏車的人
let movers = [];

// 建立全域陣列，用來存放可走平台、橋樑、不可穿越障礙物與 5 個猜謎集章點
let platformsData = [];
let bridgesData = [];
let obstaclesData = [];
let quizSpotsData = [];

// 建立全域玩家狀態物件，供 sketch.js 繪製暱稱與判斷移動
let playerState = null;

// 建立輔助函式：建立膠囊幾何體，若舊版 Three.js 沒有 CapsuleGeometry 則自動用圓柱與球體組合成群組
function createCapsuleMesh(radius, length, material, capSegments = 8, radialSegments = 12) {
  // 判斷目前環境的 THREE 是否支援原生 CapsuleGeometry
  if (typeof THREE.CapsuleGeometry === 'function') {
    // 建立原生膠囊幾何體
    const geo = new THREE.CapsuleGeometry(radius, length, capSegments, radialSegments);
    // 建立並回傳膠囊網格物件
    return new THREE.Mesh(geo, material);
  }

  // 若為較舊版 Three.js，建立一個群組用來拼出膠囊外觀
  const group = new THREE.Group();
  // 建立中間圓柱幾何體
  const cylGeo = new THREE.CylinderGeometry(radius, radius, length, radialSegments);
  // 建立中間圓柱網格
  const cyl = new THREE.Mesh(cylGeo, material);
  // 將中間圓柱加入群組
  group.add(cyl);

  // 建立上下兩端半球幾何體
  const capGeo = new THREE.SphereGeometry(radius, radialSegments, capSegments);
  // 建立頂端半球網格
  const topCap = new THREE.Mesh(capGeo, material);
  // 設定頂端半球位於圓柱上緣
  topCap.position.y = length / 2;
  // 加入群組
  group.add(topCap);

  // 建立底端半球網格
  const botCap = new THREE.Mesh(capGeo, material);
  // 設定底端半球位於圓柱下緣
  botCap.position.y = -length / 2;
  // 加入群組
  group.add(botCap);

  // 回傳組合好的膠囊群組
  return group;
}

// 建立輔助函式：為角色頭部加上一對眼睛（白色眼白＋深色瞳孔，朝向局部 +Z 前方）
function addCharacterEyes(headGroup, headRadius = 0.42, zOffset = 0.03) {
  // 建立眼白材質
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  // 建立瞳孔材質
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });

  // 眼睛左右間距與高度位置
  const eyeX = headRadius * 0.36;
  const eyeY = headRadius * 0.06;
  const eyeZ = headRadius * 0.88 + zOffset;

  [-eyeX, eyeX].forEach(ex => {
    // 眼白球體
    const whiteMesh = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 0.2, 10, 10), eyeWhiteMat);
    whiteMesh.position.set(ex, eyeY, eyeZ);
    headGroup.add(whiteMesh);

    // 瞳孔球體
    const pupilMesh = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 0.11, 10, 10), pupilMat);
    pupilMesh.position.set(ex * 1.02, eyeY, eyeZ + headRadius * 0.11);
    headGroup.add(pupilMesh);
  });
}

// 建立並初始化 3D 場景的主函式
function buildScene(scene) {
  // 清空先前可能殘留的場景資料
  movers = [];
  platformsData = [];
  bridgesData = [];
  obstaclesData = [];
  quizSpotsData = [];
  playerState = null;

  // 設定場景背景色為淡藍色
  scene.background = new THREE.Color(0xbbe6f6);
  // 設定指數霧效，讓遠處水面與背景過渡更柔和自然
  scene.fog = new THREE.FogExp2(0xbbe6f6, 0.0065);

  // 建立環境光，提供整體均勻的基礎照明
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
  // 將環境光加入場景
  scene.add(ambientLight);

  // 建立平行光，模擬右上方灑落的太陽光
  const dirLight = new THREE.DirectionalLight(0xfff5e6, 0.85);
  // 設定平行光位置在右上方
  dirLight.position.set(35, 55, 35);
  // 開啟平行光投射陰影的功能
  dirLight.castShadow = true;
  // 設定陰影貼圖寬度解析度為 2048，讓陰影邊緣細膩柔和
  dirLight.shadow.mapSize.width = 2048;
  // 設定陰影貼圖高度解析度為 2048
  dirLight.shadow.mapSize.height = 2048;
  // 宣告陰影攝影機視錐範圍半徑變數
  const d = 56;
  // 設定陰影攝影機左邊界
  dirLight.shadow.camera.left = -d;
  // 設定陰影攝影機右邊界
  dirLight.shadow.camera.right = d;
  // 設定陰影攝影機上邊界
  dirLight.shadow.camera.top = d;
  // 設定陰影攝影機下邊界
  dirLight.shadow.camera.bottom = -d;
  // 設定陰影模糊半徑，進一步強化柔和陰影效果
  dirLight.shadow.radius = 3;
  // 微調陰影偏移量，減少自陰影造成的條紋噪點
  dirLight.shadow.bias = -0.0005;
  // 將平行光加入場景
  scene.add(dirLight);

  // 建立寬 300、深 300 的平面幾何體作為水面
  const waterGeo = new THREE.PlaneGeometry(300, 300);
  // 建立淡藍色水面標準材質
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x7ec8e3, // 設定淡藍色水色
    roughness: 0.2,  // 設定低粗糙度呈現柔和反光
    metalness: 0.1   // 設定微弱金屬感
  });
  // 結合水面幾何體與材質建立網格物件
  const water = new THREE.Mesh(waterGeo, waterMat);
  // 將垂直平面旋轉 -90 度使其水平躺在水面高度
  water.rotation.x = -Math.PI / 2;
  // 設定水面高度在 Y = 0
  water.position.y = 0;
  // 開啟水面接收其他物件陰影的功能
  water.receiveShadow = true;
  // 將水面加入場景
  scene.add(water);

  // 【保留原有】建立左後方方形平台（中心 X=-24, Z=-10, 寬 18, 深 18）
  createPlatform(scene, -24, -10, 18, 18);
  // 【保留原有】建立中央方形平台（中心 X=0, Z=5, 寬 22, 深 22）
  createPlatform(scene, 0, 5, 22, 22);
  // 【保留原有】建立右後方方形平台（中心 X=24, Z=-8, 寬 18, 深 18）
  createPlatform(scene, 24, -8, 18, 18);

  // 【新增項目 1】在中央平台前方水域旁建立一座「休閒度假小島」（中心 X=0, Z=29, 寬 18, 深 18）
  createPlatform(scene, 0, 29, 18, 18);

  // 【保留原有】建立連接左平台與中央平台的黃色欄杆橋
  createBridge(scene, -15, -10, -11, 5);
  // 【保留原有】建立連接中央平台與右平台的黃色欄杆橋
  createBridge(scene, 11, 5, 15, -8);
  // 【新增項目 1】建立連接中央主島與新休閒度假小島的黃色欄杆橋
  createBridge(scene, 0, 16, 0, 20);

  // 【保留原有】在中央平台後方建立一座由方塊、圓柱與圓錐拼成的城堡
  createCastle(scene, 0, -1.5);

  // 【保留原有】在左平台建立三棵樹（綠／紫多面體樹冠）
  createTree(scene, -29, -15, false);
  createTree(scene, -28, -4, true);
  createTree(scene, -19, -15, false);

  // 【保留原有】在中央平台建立三棵樹（綠／紫多面體樹冠）
  createTree(scene, -8, 12, false);
  createTree(scene, 8, 13, true);
  createTree(scene, -8, 0, true);

  // 【保留原有】在右平台建立三棵樹（紫／綠多面體樹冠）
  createTree(scene, 29, -13, true);
  createTree(scene, 28, -2, false);
  createTree(scene, 19, -13, false);

  // 【新增項目 1 & 2】在休閒度假小島周圍種植多邊形綠樹與紫紅樹，保留中間活動走道
  createTree(scene, -6.5, 23, false);
  createTree(scene, 6.5, 23, true);
  createTree(scene, -6.5, 35, true);
  createTree(scene, 6.5, 35, false);

  // 【保留原有】放置長椅
  createBench(scene, -24, -15, 0);
  createBench(scene, 0, 13, Math.PI);
  createBench(scene, 24, -13, 0);

  // 【保留原有】放置路燈
  createStreetLamp(scene, -17, -4);
  createStreetLamp(scene, -9, 6);
  createStreetLamp(scene, 9, 8);
  createStreetLamp(scene, 17, -12);

  // 【新增項目 2】建立《天天玩樂園》熱鬧小鎮設施、草地區塊與石板人行道
  buildPlayTogetherTown(scene);

  // 【新增項目 3】建立《蠟筆小新》趣味低多邊形彩蛋
  buildShinChanEasterEggs(scene);

  // 【新增功能】建立地圖上 5 個四選一猜謎集章點
  buildFiveQuizSpots();

  // 【保留原有】走路路人 1、2、3 與騎腳踏車公仔 1、2
  createWalker(scene, [
    new THREE.Vector3(-6, 1.5, 9),
    new THREE.Vector3(6, 1.5, 9),
    new THREE.Vector3(6, 1.5, 13),
    new THREE.Vector3(-6, 1.5, 13)
  ], 0.045, {
    shirtColor: 0xff6b6b,
    hairColor: 0x3b2314,
    hasHat: true,
    hatColor: 0xfacc15,
    hasBackpack: true,
    backpackColor: 0x2563eb,
    hasPet: true,
    petColor: 0xd97706
  });

  createWalker(scene, [
    new THREE.Vector3(-24, 1.5, -10),
    new THREE.Vector3(-15, 1.5, -10),
    new THREE.Vector3(-13, 1.5, -2.5),
    new THREE.Vector3(-11, 1.5, 5),
    new THREE.Vector3(-5, 1.5, 7),
    new THREE.Vector3(-5, 1.5, 12),
    new THREE.Vector3(-11, 1.5, 5),
    new THREE.Vector3(-13, 1.5, -2.5),
    new THREE.Vector3(-15, 1.5, -10)
  ], 0.05, {
    shirtColor: 0x4ecdc4,
    hairColor: 0x1e293b,
    hasHat: false,
    hasBackpack: true,
    backpackColor: 0xf97316,
    hasPet: false
  });

  createWalker(scene, [
    new THREE.Vector3(18, 1.5, -12),
    new THREE.Vector3(28, 1.5, -12),
    new THREE.Vector3(28, 1.5, -4),
    new THREE.Vector3(20, 1.5, -4)
  ], 0.04, {
    shirtColor: 0xa855f7,
    hairColor: 0x7c2d12,
    hasHat: true,
    hatColor: 0xec4899,
    hasBackpack: false,
    hasPet: true,
    petColor: 0xf8fafc
  });

  createCyclist(scene, [
    new THREE.Vector3(4, 1.5, 7),
    new THREE.Vector3(11, 1.5, 5),
    new THREE.Vector3(13, 1.5, -1.5),
    new THREE.Vector3(15, 1.5, -8),
    new THREE.Vector3(25, 1.5, -8),
    new THREE.Vector3(15, 1.5, -8),
    new THREE.Vector3(13, 1.5, -1.5),
    new THREE.Vector3(11, 1.5, 5)
  ], 0.09, {
    shirtColor: 0xff9f1c,
    hairColor: 0x27272a,
    hasHat: true,
    hatColor: 0x0ea5e9,
    hasBackpack: true,
    backpackColor: 0xef4444
  });

  createCyclist(scene, [
    new THREE.Vector3(-7, 1.5, 11),
    new THREE.Vector3(7, 1.5, 11),
    new THREE.Vector3(7, 1.5, 14),
    new THREE.Vector3(-7, 1.5, 14)
  ], 0.08, {
    shirtColor: 0x22c55e,
    hairColor: 0x92400e,
    hasHat: false,
    hasBackpack: false
  });
}

// 建立《天天玩樂園》風格熱鬧小鎮設施、草地區塊與石板人行道
function buildPlayTogetherTown(scene) {
  createGrassPatch(scene, -24, -10, 11, 11);
  createGrassPatch(scene, 24, -8, 11, 11);
  createGrassPatch(scene, -4.5, 32, 5.5, 5.5);

  createStoneWalkway(scene, 0, 13.5, 2.8, 3.5);
  createStoneWalkway(scene, 0, 23, 2.8, 4.5);

  createShopStall(scene, -21, -7, 0xff8fab, 0xffe5ec, '冰淇淋攤', 1.45);
  createShopStall(scene, 21, -5, 0x8ecae6, 0xfaf0ca, '海景咖啡廳', 1.55);
  createShopStall(scene, 5.5, 25, 0x38bdf8, 0xfacc15, '度假便利商店', 1.5);

  createFountain(scene, 0, 27.5);

  createFlowerBed(scene, -19, -11, 0xf43f5e);
  createFlowerBed(scene, 19, -10, 0xfbbf24);
  createFlowerBed(scene, 4.5, 33.5, 0xec4899);

  createSmallFence(scene, -5.5, 26.5, 2.6, 0);
  createSmallFence(scene, 5.5, 29.5, 2.6, 0);

  createPicnicMat(scene, -4.5, 32.5);

  createVendingMachine(scene, 25.5, -5.5, -Math.PI / 2);
  createSignpost(scene, 0, 21.5);
}

// 建立淺綠草地區塊
function createGrassPatch(scene, x, z, width, depth) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.9 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, depth), mat);
  mesh.position.set(x, 1.53, z);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// 建立石板人行道
function createStoneWalkway(scene, x, z, width, depth) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.05, depth), mat);
  mesh.position.set(x, 1.525, z);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// 建立彩色低多邊形小商店
function createShopStall(scene, x, z, awningColor, bodyColor, label, radius) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.65 });
  const awningMat = new THREE.MeshStandardMaterial({ color: awningColor, roughness: 0.5, flatShading: true });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 2.4), bodyMat);
  body.position.set(0, 2.6, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.2, 4), awningMat);
  roof.position.set(0, 4.3, 0);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  group.add(roof);

  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.8, 0.6), counterMat);
  counter.position.set(0, 1.9, 1.35);
  counter.castShadow = true;
  group.add(counter);

  group.position.set(x, 0, z);
  scene.add(group);

  obstaclesData.push({ x: x, z: z, radius: radius, label: label });
}

// 建立噴水池
function createFountain(scene, x, z) {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2 });

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.8, 0.55, 16), stoneMat);
  rim.position.set(0, 1.77, 0);
  rim.castShadow = true;
  rim.receiveShadow = true;
  group.add(rim);

  const poolWater = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.45, 16), waterMat);
  poolWater.position.set(0, 1.75, 0);
  group.add(poolWater);

  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 1.2, 10), stoneMat);
  spout.position.set(0, 2.2, 0);
  spout.castShadow = true;
  group.add(spout);

  const splash = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12), waterMat);
  splash.position.set(0, 2.95, 0);
  group.add(splash);

  group.position.set(x, 0, z);
  scene.add(group);

  obstaclesData.push({ x: x, z: z, radius: 1.9, label: '噴水池' });
}

// 建立花圃
function createFlowerBed(scene, x, z, flowerColor) {
  const group = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });
  const flowerMat = new THREE.MeshStandardMaterial({ color: flowerColor, roughness: 0.5, flatShading: true });

  const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 1.3), boxMat);
  box.position.set(0, 1.72, 0);
  box.castShadow = true;
  box.receiveShadow = true;
  group.add(box);

  const offsets = [[-0.6, -0.25], [0, 0.2], [0.6, -0.2], [0.25, -0.25]];
  offsets.forEach(pt => {
    const bud = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), flowerMat);
    bud.position.set(pt[0], 2.05, pt[1]);
    bud.castShadow = true;
    group.add(bud);
  });

  group.position.set(x, 0, z);
  scene.add(group);
  obstaclesData.push({ x: x, z: z, radius: 1.15, label: '花圃' });
}

// 建立小圍欄
function createSmallFence(scene, x, z, span, rotY) {
  const group = new THREE.Group();
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.6 });

  const bar = new THREE.Mesh(new THREE.BoxGeometry(span, 0.14, 0.14), fenceMat);
  bar.position.set(0, 2.05, 0);
  bar.castShadow = true;
  group.add(bar);

  [-span / 2, 0, span / 2].forEach(px => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.7, 8), fenceMat);
    post.position.set(px, 1.85, 0);
    post.castShadow = true;
    group.add(post);
  });

  group.position.set(x, 0, z);
  group.rotation.y = rotY;
  scene.add(group);
  obstaclesData.push({ x: x, z: z, radius: span * 0.4, label: '小圍欄' });
}

// 建立野餐墊
function createPicnicMat(scene, x, z) {
  const group = new THREE.Group();
  const matMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.05, 2.2),
    new THREE.MeshStandardMaterial({ color: 0xf87171, roughness: 0.8 })
  );
  matMesh.position.set(0, 1.56, 0);
  matMesh.receiveShadow = true;
  group.add(matMesh);

  const basket = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.42, 0.5),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 })
  );
  basket.position.set(-0.6, 1.78, -0.3);
  basket.castShadow = true;
  group.add(basket);

  group.position.set(x, 0, z);
  scene.add(group);
}

// 建立飲料自動販賣機
function createVendingMachine(scene, x, z, rotY) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 2.1, 0.9),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
  );
  body.position.set(0, 2.55, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.9, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.2 })
  );
  panel.position.set(0, 2.85, 0.46);
  group.add(panel);

  group.position.set(x, 0, z);
  group.rotation.y = rotY;
  scene.add(group);
  obstaclesData.push({ x: x, z: z, radius: 0.8, label: '飲料販賣機' });
}

// 建立小鎮路標
function createSignpost(scene, x, z) {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 })
  );
  pole.position.set(0, 2.6, 0);
  pole.castShadow = true;
  group.add(pole);

  const signA = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.35, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.5 })
  );
  signA.position.set(0.35, 3.35, 0);
  signA.castShadow = true;
  group.add(signA);

  group.position.set(x, 0, z);
  scene.add(group);
  obstaclesData.push({ x: x, z: z, radius: 0.5, label: '路標' });
}

// 建立《蠟筆小新》風格趣味低多邊形彩蛋
function buildShinChanEasterEggs(scene) {
  createShiroDog(scene, -2.5, 32.5);
  createActionMaskStand(scene, 7.5, 3.5);
  createChocobiDino(scene, -3.8, 24.5);
  createFutabaBus(scene, 5.5, 31.0);
}

// 建立小白風格白色小狗（含眼睛）
function createShiroDog(scene, x, z) {
  const dog = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });

  const body = createCapsuleMesh(0.22, 0.34, whiteMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 1.82, 0);
  body.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
  dog.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 14), whiteMat);
  head.position.set(0, 2.15, 0.28);
  head.castShadow = true;
  dog.add(head);

  // 加上小白的雙眼
  [-0.12, 0.12].forEach(ex => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), darkMat);
    eye.position.set(ex, 2.21, 0.6);
    dog.add(eye);
  });

  [-0.3, 0.3].forEach(ex => {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.14), whiteMat);
    ear.position.set(ex, 2.08, 0.26);
    ear.castShadow = true;
    dog.add(ear);
  });

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), darkMat);
  nose.position.set(0, 2.12, 0.62);
  dog.add(nose);

  dog.position.set(x, 0, z);
  scene.add(dog);
  obstaclesData.push({ x: x, z: z, radius: 0.65, label: '小白小狗' });
}

// 建立紅白配色動感超人風格立牌
function createActionMaskStand(scene, x, z) {
  const group = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4, flatShading: true });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, flatShading: true });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 8), postMat);
  post.position.set(0, 2.7, 0);
  post.castShadow = true;
  group.add(post);

  const outerRing = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.2, 6), redMat);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.set(0, 3.6, 0);
  outerRing.castShadow = true;
  group.add(outerRing);

  const innerCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), whiteMat);
  innerCore.position.set(0, 3.6, 0.12);
  innerCore.castShadow = true;
  group.add(innerCore);

  group.position.set(x, 0, z);
  scene.add(group);
  obstaclesData.push({ x: x, z: z, radius: 0.9, label: '動感超人立牌' });
}

// 建立綠色恐龍造型立牌（巧克比風格，含眼睛）
function createChocobiDino(scene, x, z) {
  const dino = new THREE.Group();
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.5, flatShading: true });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5, flatShading: true });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });

  const torso = createCapsuleMesh(0.32, 0.45, greenMat);
  torso.position.set(0, 2.15, 0);
  torso.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
  dino.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), bellyMat);
  belly.position.set(0, 2.08, 0.18);
  dino.add(belly);

  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), greenMat);
  head.position.set(0, 2.85, 0.12);
  head.castShadow = true;
  dino.add(head);

  // 巧克比恐龍雙眼
  [-0.16, 0.16].forEach(ex => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), eyeMat);
    eye.position.set(ex, 2.9, 0.48);
    dino.add(eye);
  });

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.75, 6), greenMat);
  tail.rotation.x = -Math.PI / 2.6;
  tail.position.set(0, 1.95, -0.45);
  tail.castShadow = true;
  dino.add(tail);

  dino.position.set(x, 0, z);
  scene.add(dino);
  obstaclesData.push({ x: x, z: z, radius: 0.85, label: '巧克比恐龍' });
}

// 建立日式雙葉幼稚園風格小校車
function createFutabaBus(scene, x, z) {
  const bus = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const redRoofMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 3.2), yellowMat);
  chassis.position.set(0, 2.35, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bus.add(chassis);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.25, 2.9), redRoofMat);
  roof.position.set(0, 3.05, 0);
  roof.castShadow = true;
  bus.add(roof);

  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.18, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  [[-0.88, 1.82, 1.0], [0.88, 1.82, 1.0], [-0.88, 1.82, -1.0], [0.88, 1.82, -1.0]].forEach(wp => {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wp[0], wp[1], wp[2]);
    w.castShadow = true;
    bus.add(w);
  });

  bus.position.set(x, 0, z);
  bus.rotation.y = -Math.PI / 3;
  scene.add(bus);
  obstaclesData.push({ x: x, z: z, radius: 1.75, label: '雙葉小校車' });
}

// 建立地圖上的 5 個四選一猜謎集章點
function buildFiveQuizSpots() {
  quizSpotsData = [
    {
      id: 1,
      name: '城堡廣場',
      x: 0,
      z: 3.5,
      solved: false,
      question: '猜謎題：什麼東西越洗越髒？',
      options: ['衣服', '水', '地板', '抹布'],
      answerIndex: 1
    },
    {
      id: 2,
      name: '左岸花圃',
      x: -22,
      z: -8,
      solved: false,
      question: '猜謎題：什麼花不能聞，也不能摘？',
      options: ['向日葵', '玫瑰花', '煙花', '櫻花'],
      answerIndex: 2
    },
    {
      id: 3,
      name: '右岸咖啡角',
      x: 22,
      z: -7,
      solved: false,
      question: '猜謎題：一隻猴子站在樹梢上，猜一種水果？',
      options: ['香蕉', '蘋果', '葡萄', '西瓜'],
      answerIndex: 0
    },
    {
      id: 4,
      name: '度假噴水池',
      x: 0,
      z: 30.5,
      solved: false,
      question: '猜謎題：什麼門永遠關不上？',
      options: ['木門', '鐵門', '球門', '玻璃門'],
      answerIndex: 2
    },
    {
      id: 5,
      name: '野餐小徑',
      x: -2.5,
      z: 35,
      solved: false,
      question: '猜謎題：哪一種海綿最不會吸水？',
      options: ['洗碗海綿', '化妝海綿', '海綿寶寶', '泡棉墊'],
      answerIndex: 2
    }
  ];
}

// 動態繪製黃黑斜條紋貼圖並轉為 Three.js CanvasTexture 的函式
function createHazardStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#1e293b';
  for (let i = -64; i < canvas.width + 64; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 16, 64);
    ctx.lineTo(i - 32, 64);
    ctx.closePath();
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 1);
  return texture;
}

// 建立單一方形平台的函式，並記錄其可走範圍
function createPlatform(scene, x, z, width, depth) {
  const height = 1.5;
  const geo = new THREE.BoxGeometry(width, height, depth);
  const stripeTex = createHazardStripeTexture();

  const sideMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.6 });
  const topMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 });

  const materials = [sideMat, sideMat, topMat, topMat, sideMat, sideMat];

  const platform = new THREE.Mesh(geo, materials);
  platform.position.set(x, height / 2, z);
  platform.receiveShadow = true;
  platform.castShadow = true;
  scene.add(platform);

  platformsData.push({
    x: x,
    z: z,
    width: width,
    depth: depth
  });
}

// 建立連接兩點且帶有黃色欄杆的橋樑函式，並記錄橋樑可走線段範圍
function createBridge(scene, x1, z1, x2, z2) {
  const bridgeGroup = new THREE.Group();
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz) + 2;
  const width = 4;

  const deckGeo = new THREE.BoxGeometry(width, 0.4, length);
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7 });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.y = 1.4;
  deck.receiveShadow = true;
  deck.castShadow = true;
  bridgeGroup.add(deck);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
  const railGeo = new THREE.BoxGeometry(0.15, 0.15, length);

  const leftRail = new THREE.Mesh(railGeo, railMat);
  leftRail.position.set(-width / 2 + 0.15, 2.3, 0);
  leftRail.castShadow = true;
  bridgeGroup.add(leftRail);

  const rightRail = new THREE.Mesh(railGeo, railMat);
  rightRail.position.set(width / 2 - 0.15, 2.3, 0);
  rightRail.castShadow = true;
  bridgeGroup.add(rightRail);

  const postGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.9, 8);
  const steps = Math.floor(length / 1.5);
  for (let i = 0; i <= steps; i++) {
    const zPos = -length / 2 + (length / steps) * i;

    const leftPost = new THREE.Mesh(postGeo, railMat);
    leftPost.position.set(-width / 2 + 0.15, 1.85, zPos);
    leftPost.castShadow = true;
    bridgeGroup.add(leftPost);

    const rightPost = new THREE.Mesh(postGeo, railMat);
    rightPost.position.set(width / 2 - 0.15, 1.85, zPos);
    rightPost.castShadow = true;
    bridgeGroup.add(rightPost);
  }

  bridgeGroup.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
  bridgeGroup.rotation.y = Math.atan2(dx, dz);
  scene.add(bridgeGroup);

  bridgesData.push({
    ax: x1,
    az: z1,
    bx: x2,
    bz: z2,
    halfWidth: width * 0.45
  });
}

// 建立城堡函式
function createCastle(scene, x, z) {
  const castleGroup = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.5 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });

  const keepGeo = new THREE.BoxGeometry(5, 4, 4);
  const keep = new THREE.Mesh(keepGeo, wallMat);
  keep.position.set(0, 3.5, 0);
  keep.castShadow = true;
  keep.receiveShadow = true;
  castleGroup.add(keep);

  const centerTower = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 5.5, 16), wallMat);
  centerTower.position.set(0, 4.25, -0.3);
  centerTower.castShadow = true;
  centerTower.receiveShadow = true;
  castleGroup.add(centerTower);

  const centerRoof = new THREE.Mesh(new THREE.CylinderGeometry(0, 1.6, 2.2, 16), roofMat);
  centerRoof.position.set(0, 8.1, -0.3);
  centerRoof.castShadow = true;
  castleGroup.add(centerRoof);

  const topBall = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 12), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
  topBall.position.set(0, 9.3, -0.3);
  castleGroup.add(topBall);

  const cornerPositions = [
    [-2.5, 2.0],
    [2.5, 2.0],
    [-2.5, -2.0],
    [2.5, -2.0]
  ];

  cornerPositions.forEach(pos => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 4.5, 12), wallMat);
    tower.position.set(pos[0], 3.75, pos[1]);
    tower.castShadow = true;
    tower.receiveShadow = true;
    castleGroup.add(tower);

    const coneRoof = new THREE.Mesh(new THREE.CylinderGeometry(0, 1.0, 1.6, 12), roofMat);
    coneRoof.position.set(pos[0], 6.8, pos[1]);
    coneRoof.castShadow = true;
    castleGroup.add(coneRoof);
  });

  for (let bx = -1.8; bx <= 1.8; bx += 0.9) {
    const battlement = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.4), wallMat);
    battlement.position.set(bx, 5.7, 1.8);
    battlement.castShadow = true;
    castleGroup.add(battlement);
  }

  const gate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.0, 0.3), doorMat);
  gate.position.set(0, 2.5, 1.95);
  castleGroup.add(gate);

  castleGroup.position.set(x, 0, z);
  scene.add(castleGroup);

  obstaclesData.push({ x: x, z: z, radius: 3.6, label: '城堡' });
}

// 建立多邊形樹木函式（圓柱樹幹 + 三顆大小不同的綠色或紫色多面體球）
function createTree(scene, x, z, isPurple) {
  const treeGroup = new THREE.Group();

  const trunkGeo = new THREE.CylinderGeometry(0.25, 0.4, 2.2, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78553a, roughness: 0.9 });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 2.6;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  treeGroup.add(trunk);

  const colors = isPurple
    ? [0x9b5de5, 0xb5179e, 0x7209b7]
    : [0x4ade80, 0x22c55e, 0x16a34a];

  const leafConfigs = [
    { radius: 1.4, pos: [0, 4.0, 0], color: colors[0] },
    { radius: 1.1, pos: [0.5, 4.9, 0.3], color: colors[1] },
    { radius: 0.85, pos: [-0.4, 5.5, -0.2], color: colors[2] }
  ];

  leafConfigs.forEach(cfg => {
    const leafGeo = new THREE.IcosahedronGeometry(cfg.radius, 0);
    const leafMat = new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.6, flatShading: true });
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    treeGroup.add(leaf);
  });

  treeGroup.position.set(x, 0, z);
  scene.add(treeGroup);

  obstaclesData.push({ x: x, z: z, radius: 1.1, label: '樹' });
}

// 建立長椅函式
function createBench(scene, x, z, rotY) {
  const benchGroup = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.15, 0.8), woodMat);
  seat.position.set(0, 2.0, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  benchGroup.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 0.12), woodMat);
  back.position.set(0, 2.4, -0.35);
  back.rotation.x = -0.15;
  back.castShadow = true;
  benchGroup.add(back);

  const legGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8);
  const legPositions = [[-1.0, 1.75, 0.28], [1.0, 1.75, 0.28], [-1.0, 1.75, -0.28], [1.0, 1.75, -0.28]];
  legPositions.forEach(pos => {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(pos[0], pos[1], pos[2]);
    leg.castShadow = true;
    benchGroup.add(leg);
  });

  benchGroup.position.set(x, 0, z);
  benchGroup.rotation.y = rotY;
  scene.add(benchGroup);

  obstaclesData.push({ x: x, z: z, radius: 1.25, label: '長椅' });
}

// 建立路燈函式
function createStreetLamp(scene, x, z) {
  const lampGroup = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 0.4, 12), poleMat);
  base.position.y = 1.7;
  base.castShadow = true;
  lampGroup.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.2, 12), poleMat);
  pole.position.y = 3.8;
  pole.castShadow = true;
  lampGroup.add(pole);

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0.8
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 16), bulbMat);
  bulb.position.y = 6.0;
  lampGroup.add(bulb);

  lampGroup.position.set(x, 0, z);
  scene.add(lampGroup);

  obstaclesData.push({ x: x, z: z, radius: 0.65, label: '路燈' });
}

// 建立可愛大頭（頭身比約 1 : 1.5）角色本體群組，並加上眼睛
function buildCuteCharacter(options = {}) {
  const shirtColor = options.shirtColor || 0xff6b6b;
  const hairColor = options.hairColor || 0x3b2314;
  const pantsColor = options.pantsColor || 0x334155;
  const hasHat = Boolean(options.hasHat);
  const hatColor = options.hatColor || 0xfacc15;
  const hasBackpack = Boolean(options.hasBackpack);
  const backpackColor = options.backpackColor || 0x2563eb;

  const person = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffcdb2, roughness: 0.6 });
  const clothMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.7 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.7 });

  const headRadius = 0.42;
  const bodyLength = 0.25;
  const bodyRadius = 0.24;

  const body = createCapsuleMesh(bodyRadius, bodyLength, clothMat);
  body.position.set(0, 0.92, 0);
  body.traverse(obj => { if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = true; } });
  person.add(body);

  if (hasBackpack) {
    const packMat = new THREE.MeshStandardMaterial({ color: backpackColor, roughness: 0.6 });
    const backpack = createCapsuleMesh(0.16, 0.22, packMat);
    backpack.position.set(0, 0.96, -0.32);
    backpack.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
    person.add(backpack);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0.03);

  const head = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 16, 16), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // 為角色頭部加上眼睛
  addCharacterEyes(headGroup, headRadius, 0.02);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 1.04, 16, 16), hairMat);
  hair.position.set(0, 0.09, -0.06);
  hair.castShadow = true;
  headGroup.add(hair);

  if (hasHat) {
    const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.5 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(headRadius * 1.15, headRadius * 1.15, 0.06, 16), hatMat);
    brim.position.set(0, headRadius * 0.85, 0.04);
    brim.rotation.x = 0.12;
    brim.castShadow = true;
    headGroup.add(brim);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(headRadius * 0.72, headRadius * 0.85, 0.24, 16), hatMat);
    crown.position.set(0, headRadius * 1.02, 0);
    crown.castShadow = true;
    headGroup.add(crown);
  }

  person.add(headGroup);

  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(-0.32, 1.14, 0);
  const leftArm = createCapsuleMesh(0.08, 0.28, skinMat);
  leftArm.position.set(0, -0.2, 0);
  leftArm.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
  leftShoulder.add(leftArm);
  person.add(leftShoulder);

  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(0.32, 1.14, 0);
  const rightArm = createCapsuleMesh(0.08, 0.28, skinMat);
  rightArm.position.set(0, -0.2, 0);
  rightArm.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
  rightShoulder.add(rightArm);
  person.add(rightShoulder);

  const leftHip = new THREE.Group();
  leftHip.position.set(-0.13, 0.66, 0);
  const leftLeg = createCapsuleMesh(0.095, 0.34, pantsMat);
  leftLeg.position.set(0, -0.26, 0);
  leftLeg.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
  leftHip.add(leftLeg);
  person.add(leftHip);

  const rightHip = new THREE.Group();
  rightHip.position.set(0.13, 0.66, 0);
  const rightLeg = createCapsuleMesh(0.095, 0.34, pantsMat);
  rightLeg.position.set(0, -0.26, 0);
  rightLeg.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
  rightHip.add(rightLeg);
  person.add(rightHip);

  return { person, leftShoulder, rightShoulder, leftHip, rightHip };
}

// 建立小寵物群組的輔助函式（含眼睛）
function createPetGroup(scene, petColor, startPos) {
  const petGroup = new THREE.Group();
  const petMat = new THREE.MeshStandardMaterial({ color: petColor, roughness: 0.6 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });

  const petBody = createCapsuleMesh(0.14, 0.24, petMat);
  petBody.rotation.x = Math.PI / 2;
  petBody.position.set(0, 0.22, 0);
  petBody.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
  petGroup.add(petBody);

  const petHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), petMat);
  petHead.position.set(0, 0.36, 0.18);
  petHead.castShadow = true;
  petGroup.add(petHead);

  // 寵物雙眼
  [-0.07, 0.07].forEach(ex => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeMat);
    eye.position.set(ex, 0.4, 0.34);
    petGroup.add(eye);
  });

  petGroup.position.set(startPos.x + 0.65, startPos.y, startPos.z - 0.65);
  scene.add(petGroup);
  return petGroup;
}

// 建立玩家角色並加入場景
function spawnPlayer(scene, config) {
  const charParts = buildCuteCharacter(config);
  const startPos = new THREE.Vector3(0, 1.5, 7);
  charParts.person.position.copy(startPos);
  scene.add(charParts.person);

  let petGroup = null;
  if (config.hasPet) {
    petGroup = createPetGroup(scene, config.petColor || 0xf59e0b, startPos);
  }

  playerState = {
    nickname: config.nickname || '小新旅人',
    mesh: charParts.person,
    leftShoulder: charParts.leftShoulder,
    rightShoulder: charParts.rightShoulder,
    leftHip: charParts.leftHip,
    rightHip: charParts.rightHip,
    petGroup: petGroup,
    targetPos: null,
    moveSpeed: 6.5,
    radius: 0.55,
    walkPhase: 0
  };
}

// 判斷 (x, z) 是否在合法可走陸地上（任一平台內或任一橋樑範圍內，排除水面）
function isWalkableXZ(x, z, margin = 0.5) {
  for (let i = 0; i < bridgesData.length; i++) {
    const b = bridgesData[i];
    const abx = b.bx - b.ax;
    const abz = b.bz - b.az;
    const abLenSq = abx * abx + abz * abz;
    if (abLenSq > 0.0001) {
      let t = ((x - b.ax) * abx + (z - b.az) * abz) / abLenSq;
      t = Math.max(-0.15, Math.min(1.15, t));
      const projX = b.ax + t * abx;
      const projZ = b.az + t * abz;
      const dist = Math.hypot(x - projX, z - projZ);
      if (dist <= b.halfWidth) {
        return true;
      }
    }
  }

  for (let i = 0; i < platformsData.length; i++) {
    const p = platformsData[i];
    const halfW = p.width / 2 - margin;
    const halfD = p.depth / 2 - margin;
    if (Math.abs(x - p.x) <= halfW && Math.abs(z - p.z) <= halfD) {
      return true;
    }
  }

  return false;
}

// 取得所有不可穿越障礙物
function getAllObstacles() {
  const list = obstaclesData.slice();
  for (let i = 0; i < movers.length; i++) {
    const m = movers[i];
    list.push({
      x: m.mesh.position.x,
      z: m.mesh.position.z,
      radius: m.type === 'cyclist' ? 1.05 : 0.75,
      label: '行人'
    });
  }
  return list;
}

// 檢查某點是否與不可穿越障礙物重疊
function hitsObstacle(x, z, playerRadius) {
  const obsList = getAllObstacles();
  for (let i = 0; i < obsList.length; i++) {
    const o = obsList[i];
    const d = Math.hypot(x - o.x, z - o.z);
    if (d < playerRadius + o.radius) {
      return o;
    }
  }
  return null;
}

// 接收滑鼠點擊座標並設定玩家移動目標
function setPlayerMoveTarget(x, z) {
  if (!playerState) return { ok: false, reason: '' };

  if (!isWalkableXZ(x, z, 0.35)) {
    return { ok: false, reason: '不能走到水面上或平台邊緣外！' };
  }

  const hitObs = hitsObstacle(x, z, playerState.radius);
  if (hitObs) {
    let ang = Math.atan2(z - hitObs.z, x - hitObs.x);
    if (Math.abs(x - hitObs.x) < 0.001 && Math.abs(z - hitObs.z) < 0.001) {
      ang = Math.PI / 2;
    }
    const safeDist = hitObs.radius + playerState.radius + 0.25;
    const adjX = hitObs.x + Math.cos(ang) * safeDist;
    const adjZ = hitObs.z + Math.sin(ang) * safeDist;
    if (isWalkableXZ(adjX, adjZ, 0.35)) {
      playerState.targetPos = new THREE.Vector3(adjX, 1.5, adjZ);
      return { ok: true, reason: '' };
    }
    return { ok: false, reason: `那裡有${hitObs.label}擋住，無法直接穿過！` };
  }

  playerState.targetPos = new THREE.Vector3(x, 1.5, z);
  return { ok: true, reason: '' };
}

// 更新玩家移動、防穿模推擠、防下水與關節擺動
function updatePlayer(time, dt) {
  if (!playerState || !playerState.mesh) return;

  let isMoving = false;
  const curPos = playerState.mesh.position;

  if (playerState.targetPos) {
    const dx = playerState.targetPos.x - curPos.x;
    const dz = playerState.targetPos.z - curPos.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.15) {
      isMoving = true;
      const step = Math.min(dist, playerState.moveSpeed * dt);
      let dirX = dx / dist;
      let dirZ = dz / dist;

      const aheadX = curPos.x + dirX * (playerState.radius + 0.45);
      const aheadZ = curPos.z + dirZ * (playerState.radius + 0.45);
      if (hitsObstacle(aheadX, aheadZ, playerState.radius * 0.85)) {
        const leftAng = Math.atan2(dirZ, dirX) + Math.PI * 0.42;
        const rightAng = Math.atan2(dirZ, dirX) - Math.PI * 0.42;
        const lx = curPos.x + Math.cos(leftAng) * step;
        const lz = curPos.z + Math.sin(leftAng) * step;
        const rx = curPos.x + Math.cos(rightAng) * step;
        const rz = curPos.z + Math.sin(rightAng) * step;

        const leftOk = isWalkableXZ(lx, lz, 0.35) && !hitsObstacle(lx, lz, playerState.radius);
        const rightOk = isWalkableXZ(rx, rz, 0.35) && !hitsObstacle(rx, rz, playerState.radius);

        if (leftOk) {
          dirX = Math.cos(leftAng);
          dirZ = Math.sin(leftAng);
        } else if (rightOk) {
          dirX = Math.cos(rightAng);
          dirZ = Math.sin(rightAng);
        }
      }

      const nextX = curPos.x + dirX * step;
      const nextZ = curPos.z + dirZ * step;

      if (isWalkableXZ(nextX, nextZ, 0.35)) {
        curPos.x = nextX;
        curPos.z = nextZ;
      } else {
        playerState.targetPos = null;
        isMoving = false;
      }

      const lookTarget = new THREE.Vector3(curPos.x + dirX, curPos.y, curPos.z + dirZ);
      playerState.mesh.lookAt(lookTarget);
    } else {
      playerState.targetPos = null;
    }
  }

  const obsList = getAllObstacles();
  for (let i = 0; i < obsList.length; i++) {
    const o = obsList[i];
    const ox = curPos.x - o.x;
    const oz = curPos.z - o.z;
    const d = Math.hypot(ox, oz);
    const minDist = playerState.radius + o.radius;
    if (d < minDist) {
      const pushAng = d > 0.0001 ? Math.atan2(oz, ox) : 0;
      const pushX = o.x + Math.cos(pushAng) * minDist;
      const pushZ = o.z + Math.sin(pushAng) * minDist;
      if (isWalkableXZ(pushX, pushZ, 0.2)) {
        curPos.x = pushX;
        curPos.z = pushZ;
      }
    }
  }

  if (isMoving) {
    playerState.walkPhase += dt * 10;
    const swing = Math.sin(playerState.walkPhase) * 0.55;
    playerState.leftHip.rotation.x = swing;
    playerState.rightHip.rotation.x = -swing;
    playerState.leftShoulder.rotation.x = -swing * 0.85;
    playerState.rightShoulder.rotation.x = swing * 0.85;
  } else {
    playerState.leftHip.rotation.x *= 0.8;
    playerState.rightHip.rotation.x *= 0.8;
    playerState.leftShoulder.rotation.x *= 0.8;
    playerState.rightShoulder.rotation.x *= 0.8;
  }

  if (playerState.petGroup) {
    const backOffset = new THREE.Vector3(0.65, 0, -0.75);
    backOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), playerState.mesh.rotation.y);
    const petTargetX = curPos.x + backOffset.x;
    const petTargetZ = curPos.z + backOffset.z;

    if (isWalkableXZ(petTargetX, petTargetZ, 0.1)) {
      playerState.petGroup.position.x = THREE.MathUtils.lerp(playerState.petGroup.position.x, petTargetX, 0.15);
      playerState.petGroup.position.z = THREE.MathUtils.lerp(playerState.petGroup.position.z, petTargetZ, 0.15);
    }

    const hop = isMoving ? Math.abs(Math.sin(time * 12)) * 0.09 : Math.abs(Math.sin(time * 3)) * 0.02;
    playerState.petGroup.position.y = curPos.y + hop;
    playerState.petGroup.rotation.y = playerState.mesh.rotation.y;
  }
}

// 建立走路路人函式
function createWalker(scene, waypoints, speed, options = {}) {
  const hasPet = Boolean(options.hasPet);
  const petColor = options.petColor || 0xd97706;

  const charParts = buildCuteCharacter(options);
  const person = charParts.person;

  person.position.copy(waypoints[0]);
  scene.add(person);

  let petGroup = null;
  if (hasPet) {
    petGroup = createPetGroup(scene, petColor, waypoints[0]);
  }

  movers.push({
    mesh: person,
    waypoints: waypoints,
    currentIndex: 0,
    progress: 0,
    speed: speed,
    type: 'walker',
    leftShoulder: charParts.leftShoulder,
    rightShoulder: charParts.rightShoulder,
    leftHip: charParts.leftHip,
    rightHip: charParts.rightHip,
    petGroup: petGroup
  });
}

// 建立騎腳踏車公仔函式（含眼睛）
function createCyclist(scene, waypoints, speed, options = {}) {
  const jerseyColor = options.jerseyColor || 0xff9f1c;
  const hairColor = options.hairColor || 0x27272a;
  const pantsColor = options.pantsColor || 0x1e293b;
  const hasHat = Boolean(options.hasHat);
  const hatColor = options.hatColor || 0x0ea5e9;
  const hasBackpack = Boolean(options.hasBackpack);
  const backpackColor = options.backpackColor || 0xef4444;

  const cyclistGroup = new THREE.Group();

  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.4 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffcdb2, roughness: 0.6 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.7 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.7 });

  const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.1, 16);
  wheelGeo.rotateZ(Math.PI / 2);

  const frontWheel = new THREE.Mesh(wheelGeo, wheelMat);
  frontWheel.position.set(0, 0.35, 0.65);
  frontWheel.castShadow = true;
  cyclistGroup.add(frontWheel);

  const backWheel = new THREE.Mesh(wheelGeo, wheelMat);
  backWheel.position.set(0, 0.35, -0.65);
  backWheel.castShadow = true;
  cyclistGroup.add(backWheel);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 1.3), frameMat);
  frame.position.set(0, 0.56, 0);
  frame.castShadow = true;
  cyclistGroup.add(frame);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.32), wheelMat);
  seat.position.set(0, 0.76, -0.22);
  cyclistGroup.add(seat);

  const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.08), wheelMat);
  handlebar.position.set(0, 0.98, 0.52);
  cyclistGroup.add(handlebar);

  const torso = createCapsuleMesh(0.22, 0.22, shirtMat);
  torso.position.set(0, 1.06, -0.18);
  torso.rotation.x = 0.28;
  torso.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
  cyclistGroup.add(torso);

  if (hasBackpack) {
    const packMat = new THREE.MeshStandardMaterial({ color: backpackColor, roughness: 0.6 });
    const backpack = createCapsuleMesh(0.15, 0.2, packMat);
    backpack.position.set(0, 1.12, -0.44);
    backpack.rotation.x = 0.28;
    backpack.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
    cyclistGroup.add(backpack);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.62, -0.06);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 16), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // 為騎腳踏車公仔加上眼睛
  addCharacterEyes(headGroup, 0.4, 0.01);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.415, 16, 16), hairMat);
  hair.position.set(0, 0.08, -0.05);
  hair.castShadow = true;
  headGroup.add(hair);

  if (hasHat) {
    const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.5 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 16), hatMat);
    brim.position.set(0, 0.35, 0.04);
    brim.castShadow = true;
    headGroup.add(brim);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.22, 16), hatMat);
    crown.position.set(0, 0.42, 0);
    crown.castShadow = true;
    headGroup.add(crown);
  }

  cyclistGroup.add(headGroup);

  const leftArm = createCapsuleMesh(0.075, 0.34, shirtMat);
  leftArm.rotation.x = Math.PI / 2 - 0.25;
  leftArm.position.set(-0.26, 1.12, 0.16);
  leftArm.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
  cyclistGroup.add(leftArm);

  const rightArm = createCapsuleMesh(0.075, 0.34, shirtMat);
  rightArm.rotation.x = Math.PI / 2 - 0.25;
  rightArm.position.set(0.26, 1.12, 0.16);
  rightArm.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
  cyclistGroup.add(rightArm);

  const leftLeg = createCapsuleMesh(0.085, 0.3, pantsMat);
  leftLeg.position.set(-0.14, 0.62, -0.04);
  leftLeg.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
  cyclistGroup.add(leftLeg);

  const rightLeg = createCapsuleMesh(0.085, 0.3, pantsMat);
  rightLeg.position.set(0.14, 0.62, -0.04);
  rightLeg.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
  cyclistGroup.add(rightLeg);

  cyclistGroup.position.copy(waypoints[0]);
  scene.add(cyclistGroup);

  movers.push({
    mesh: cyclistGroup,
    waypoints: waypoints,
    currentIndex: 0,
    progress: 0,
    speed: speed,
    type: 'cyclist',
    leftLeg: leftLeg,
    rightLeg: rightLeg
  });
}

// 每幀更新所有路人、寵物、腳踏車與玩家角色的函式
function updateScene(time, dt = 0.016) {
  movers.forEach(item => {
    const startPos = item.waypoints[item.currentIndex];
    const nextIndex = (item.currentIndex + 1) % item.waypoints.length;
    const endPos = item.waypoints[nextIndex];

    const dist = Math.max(0.001, startPos.distanceTo(endPos));
    item.progress += item.speed / dist;

    if (item.progress >= 1) {
      item.progress -= 1;
      item.currentIndex = nextIndex;
    }

    const curStart = item.waypoints[item.currentIndex];
    const curNext = item.waypoints[(item.currentIndex + 1) % item.waypoints.length];

    item.mesh.position.lerpVectors(curStart, curNext, item.progress);

    const lookTarget = new THREE.Vector3(curNext.x, item.mesh.position.y, curNext.z);
    if (lookTarget.distanceToSquared(item.mesh.position) > 0.0001) {
      item.mesh.lookAt(lookTarget);
    }

    if (item.type === 'walker') {
      const swing = Math.sin(time * 9) * 0.55;
      item.leftHip.rotation.x = swing;
      item.rightHip.rotation.x = -swing;
      item.leftShoulder.rotation.x = -swing * 0.85;
      item.rightShoulder.rotation.x = swing * 0.85;

      if (item.petGroup) {
        const backOffset = new THREE.Vector3(0.65, 0, -0.75);
        backOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), item.mesh.rotation.y);
        item.petGroup.position.x = item.mesh.position.x + backOffset.x;
        item.petGroup.position.z = item.mesh.position.z + backOffset.z;
        item.petGroup.position.y = item.mesh.position.y + Math.abs(Math.sin(time * 12)) * 0.08;
        item.petGroup.rotation.y = item.mesh.rotation.y;
      }
    }

    if (item.type === 'cyclist') {
      const leftPedalY = Math.sin(time * 10) * 0.14;
      const leftPedalZ = Math.cos(time * 10) * 0.14;
      const rightPedalY = Math.sin(time * 10 + Math.PI) * 0.14;
      const rightPedalZ = Math.cos(time * 10 + Math.PI) * 0.14;

      item.leftLeg.position.set(-0.14, 0.62 + leftPedalY, -0.04 + leftPedalZ);
      item.leftLeg.rotation.x = Math.sin(time * 10) * 0.45;

      item.rightLeg.position.set(0.14, 0.62 + rightPedalY, -0.04 + rightPedalZ);
      item.rightLeg.rotation.x = Math.sin(time * 10 + Math.PI) * 0.45;
    }
  });

  // 更新玩家角色狀態
  updatePlayer(time, dt);
}