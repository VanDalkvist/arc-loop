import semver from "semver";

const choices = new Set(["work-in-progress", "complete", "undecided"]);
const impacts = new Set(["evidence-only", "compatible-fix", "new-capability", "breaking", "uncertain"]);
const questions = [
  "Какой самостоятельный набор изменений завершён, в каком пакете и для кого? Что у его потребителя действительно меняется?",
  "Какой публичный контракт изменён: только прежнее поведение исправлено, прибавилась возможность или прежний потребитель перестаёт работать?",
  "Это поставляемое поведение (в том числе распространяемый skill, данные или зависимость) или только план, исследование и свидетельства?",
];
const docs = "https://semver.org/spec/v2.0.0.html";
const initialConvention = "minor-for-features-and-breaking";
const plain = v => typeof v === "string" && /^[0-9]/.test(v) && v.trim() === v && semver.valid(v) !== null;

// A guide for the caller's judgement. This does not inspect a repository,
// determine intent from a commit label, edit manifests, create refs or publish.
export function guide(input = {}, context = {}) {
  const { previousVersion, stage = "undecided", impact = "uncertain" } = input;
  if (!choices.has(stage) || !impacts.has(impact) ||
      (previousVersion !== undefined && !plain(previousVersion))) { const error = new Error("INVALID_RELEASE_GUIDE_INPUT"); error.code = "INVALID_RELEASE_GUIDE_INPUT"; throw error; }
  const policy = context.settings?.initialDevelopment;
  if (policy !== undefined && policy !== initialConvention && policy !== "unspecified") { const error = new Error("INVALID_INITIAL_DEVELOPMENT_CONVENTION"); error.code = "INVALID_INITIAL_DEVELOPMENT_CONVENTION"; throw error; }
  const common = {
    basis: {stage, impact, ...(previousVersion === undefined ? {} : {previousVersion})},
    questions, source: docs, scope: "advice-only",
  };
  if (stage === "work-in-progress")
    return {...common, suggestion:"no-release-now", reason:"Промежуточный коммит не образует самостоятельной поставки. Не утверждать, что выпуск опубликован."};
  if (impact === "evidence-only")
    return {...common, suggestion:"no-bump-needed", reason:"Если изменились только рабочие записи или свидетельства, а поставка для потребителя та же, новую версию можно не выпускать."};
  if (stage !== "complete" || impact === "uncertain" || previousVersion === undefined)
    return {...common, suggestion:"determine-scope", reason:"Без намерения, исходной версии и подтверждённого эффекта для потребителя номер не выбирается."};
  const version = semver.parse(previousVersion);
  if (version.prerelease.length) return {...common, suggestion:"determine-prerelease-policy", reason:"Предварительная версия: продолжение серии или первый стабильный выпуск — отдельное решение автора."};
  let bump;
  if (version.major === 0) {
    if (policy !== initialConvention)
      return {...common, suggestion:"choose-initial-development-convention", reason:"SemVer §4 допускает изменение API в 0.x. Универсального шага для этой стадии нет; примените явно выбранное правило проекта."};
    bump = impact === "compatible-fix" ? "patch" : "minor";
  } else {
    bump = impact === "breaking" ? "major" : impact === "new-capability" ? "minor" : "patch";
  }
  return {...common, suggestion:bump, candidateVersion:semver.inc(previousVersion,bump),
    reason: version.major === 0 ? "Правило этого проекта для 0.x; это не обязательная конвенция SemVer для всех проектов." : "Рекомендация для указанного влияния на версионируемый публичный API.",
    next:"Если действительно выпускаете этот срез, сохраните его ожидаемый полный Git commit из независимого источника. Локальный bump, локальный тег и успешный тест не подтверждают удалённую публикацию."};
}
