const $ = (id) => document.getElementById(id);
const steps = [
  [
    "总控",
    "运营总控",
    "安排双端推广",
    "下周推广 300 毫升去渍喷雾。抖音做短视频，小红书发图文。试着调整预算和数量，看看每份稿件可以分到多少。",
    "助手-运营总控",
    "推广需求与账号分配",
    "查看选题",
  ],
  [
    "选题",
    "情报助手 · 策划助手",
    "哪种开头更合适？",
    "同一个商品可以从使用场景切入，也可以直接展示证据。选一个方向，带到下一步的双端草稿。",
    "助手-策划",
    "逐稿选择创作方向",
    "查看双端草稿",
  ],
  [
    "创作",
    "创作助手",
    "一个选题，两份稿件",
    "商品规格和素材共用，分镜与图文各自修改、各自送审。切换平台查看同一方向的两种写法。",
    "高级-自由时间线",
    "抖音 · 多轨时间线",
    "检查文案",
  ],
  [
    "审片",
    "审片助手",
    "第三镜能过审吗？",
    "商品背标写着净含量 300 毫升。对照这句字幕，选出需要修改的两处问题。",
    "助手-审片",
    "分镜字幕与风险提示",
    "查看七日复盘",
  ],
  [
    "复盘",
    "复盘助手",
    "下次只改一个变量",
    "这条内容在七天内有 500 次自然曝光，带来 12 次点击。调整数字，观察点击率怎么变。",
    "助手-复盘",
    "七日数据与实验建议",
    "重新体验",
  ],
];
let step = 0,
  angle = 0,
  channel = 0,
  flags = [false, false],
  budget = [300, 5, 3],
  stats = [500, 12];
const drafts = [
  [
    "咖啡刚洒在白衬衫上，第一步怎么做？先拍污渍特写，再从背标找到对应的使用说明。",
    "白衬衫沾上咖啡怎么办？第一张展示污渍，第二张标出洗标，第三张说明适用范围。",
  ],
  [
    "先给背标一个特写。镜头拉近到 300 毫升的标注，再展示适用面料和操作步骤。",
    "去渍喷雾怎么选？三张图分别讲清容量、适用面料和使用注意事项，逐项标出背标依据。",
  ],
];
function screen(file, caption) {
  $("shot").src = file + ".png";
  $("shot").alt = caption;
  $("caption").textContent = "产品截图 · " + caption;
}
function fields(labels, values, max, calculate) {
  const output = document.createElement("output");
  const inputs = labels.map((name, i) => {
    const label = document.createElement("label"),
      input = document.createElement("input");
    label.textContent = name;
    input.type = "number";
    input.min = i === 1 && step === 4 ? 0 : 1;
    input.max = max[i];
    input.required = true;
    input.value = values[i];
    label.append(input);
    $("action").append(label);
    input.oninput = () => {
      values[i] = input.value;
      update();
    };
    return input;
  });
  $("action").append(output);
  function update() {
    const result = inputs.every((el) => el.validity.valid)
      ? calculate(...values.map(Number))
      : null;
    output.textContent =
      result ||
      (step === 0
        ? "请输入正整数预算（最多 100 万元），两个平台各至少 1 份，合计最多 8 份。"
        : "请填写有效的曝光与点击数，本例的点击数不超过曝光数。");
    $("next").disabled = !result;
  }
  update();
}
function choices(names, selected, handle) {
  const output = document.createElement("output");
  const buttons = names.map((name, i) => {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => {
      handle(i);
      update();
    };
    $("action").append(b);
    return b;
  });
  $("action").append(output);
  function update() {
    buttons.forEach((b, i) =>
      b.setAttribute("aria-pressed", String(selected(i))),
    );
    if (step === 1)
      output.textContent = angle
        ? "核对背标和适用面料，避免给出超出商品证据的承诺。"
        : "从真实使用情境切入，准备白衬衫和咖啡渍的近景素材。";
    if (step === 2) {
      output.textContent = drafts[angle][channel];
      if (channel) screen("R3-note", "小红书 · 图文卡片");
      else screen(...steps[2].slice(4, 6));
    }
    if (step === 3) {
      const n = flags.filter(Boolean).length;
      output.textContent =
        n === 2
          ? "两处都已找到。建议改为「净含量 300 毫升，使用前请查看背标」。画面与口播还需人工核对。"
          : n === 1
            ? "已找到一处，再检查另一处。"
            : "核对数字，再判断效果承诺有没有证据。";
      $("next").disabled = n !== 2;
    }
  }
  update();
}
function render(i, move = true) {
  step = i;
  const [, role, title, intro, file, caption, next] = steps[i];
  document
    .querySelectorAll("nav button")
    .forEach((b, j) =>
      j === i
        ? b.setAttribute("aria-current", "step")
        : b.removeAttribute("aria-current"),
    );
  $("role").textContent = role;
  $("title").textContent = title;
  $("intro").textContent = intro;
  $("action").replaceChildren();
  $("back").disabled = !i;
  $("next").textContent = next + " →";
  $("next").disabled = false;
  screen(file, caption);
  if (i === 0)
    fields(
      ["总预算（元）", "抖音（条）", "小红书（篇）"],
      budget,
      [1000000, 7, 7],
      (price, a, b) =>
        a + b <= 8 &&
        "共 " +
          (a + b) +
          " 份稿件，每份预算约 " +
          (price / (a + b)).toFixed(2) +
          " 元。",
    );
  if (i === 1)
    choices(
      ["A　从咖啡渍场景切入", "B　先看商品背标"],
      (j) => angle === j,
      (j) => (angle = j),
    );
  if (i === 2)
    choices(
      ["抖音 · 视频分镜", "小红书 · 图文笔记"],
      (j) => channel === j,
      (j) => (channel = j),
    );
  if (i === 3) {
    const quote = document.createElement("blockquote");
    quote.textContent = "「净含量 500 毫升，百分之百有效。」";
    $("action").append(quote);
    choices(
      ["500 毫升 · 规格不一致", "百分之百有效 · 绝对化承诺"],
      (j) => flags[j],
      (j) => (flags[j] = !flags[j]),
    );
  }
  if (i === 4)
    fields(
      ["自然曝光", "商品点击"],
      stats,
      [1e9, 1e9],
      (views, clicks) =>
        clicks <= views &&
        "点击率 " +
          ((clicks / views) * 100).toFixed(2) +
          "%。下轮保持商品、账号和观察窗口一致，只替换开头，对照两版表现。",
    );
  if (move) {
    $("title").focus({ preventScroll: true });
    if (matchMedia("(max-width:760px)").matches) $("panel").scrollIntoView();
  }
}
steps.forEach(([name], i) => {
  const button = document.createElement("button");
  button.innerHTML = "<span>0" + (i + 1) + "</span>" + name;
  button.onclick = () => render(i);
  document.querySelector("nav").append(button);
});
$("next").onclick = () => {
  if (step < 4) return render(step + 1);
  budget = [300, 5, 3];
  stats = [500, 12];
  angle = channel = 0;
  flags = [false, false];
  render(0);
};
$("back").onclick = () => render(step - 1);
const dialog = document.querySelector("dialog");
$("expand").onclick = $("preview").onclick = () => {
  $("largeTitle").textContent = $("large").alt = $("shot").alt;
  $("large").src = $("shot").src;
  dialog.showModal();
  document.querySelector(".zoom").scrollTo(0, 0);
};
$("close").onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close();
};
render(0, false);
