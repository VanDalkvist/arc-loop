const canonical = "https://github.com/danielmiessler/LifeOS/blob/b0f3e2457e94c15e747c1f5bc0167ee46e916c66/LifeOS/install/LIFEOS/DOCUMENTATION/ISA/ISAFormat.md";
const system = "https://github.com/danielmiessler/LifeOS/blob/b0f3e2457e94c15e747c1f5bc0167ee46e916c66/LifeOS/install/LIFEOS/DOCUMENTATION/ISA/ISASystem.md";
const sources = [canonical, system];
const probeFields = ["type", "check", "threshold", "tool"];
const text = v => typeof v === "string" && v.trim().length > 0;
const duplicates = items => {
  const count = new Map();
  for (const {id} of items) count.set(id, (count.get(id) ?? 0) + 1);
  return [...count].filter(([,n])=>n>1).map(([id])=>id);
};

// A draft-review input is deliberately transient and independent of core
// record types. The caller integrates useful refinements before fixing intent.
function structuralObservations(draft) {
  const criteria = draft.criteria ?? [];
  const fog = draft.fog ?? [];
  return {
    emptyCriterionSet: criteria.length === 0,
    duplicateCriteriaIds: duplicates(criteria),
    duplicateFogIds: duplicates(fog),
    missingProbeFields: criteria.flatMap(({id,probe})=>{
      const fields=probeFields.filter(key=>!text(probe?.[key]));
      return fields.length ? [{criterionId:id,fields}] : [];
    }),
    unresolvedFog: fog.map(({id,question,resolveWhen})=>({id,question,resolveWhen:resolveWhen ?? null})),
  };
}

export function guide(input = {}) {
  return {
    scope: "feedforward-draft-advice",
    sources,
    idealState: input.idealState ?? null,
    steps: [
      "Назови получателя, ситуацию и одну ожидаемую перемену. Проверь, что она сама по себе ценна.",
      "Выдели минимальные независимые условия результата: если A может пройти, а B провалиться, нужны разные ISC. Одно проверяемое условие на лист.",
      "Для каждого ISC назови проверку, границу успеха и средство наблюдения. Допустимая ручная или inferential проверка должна быть явно названа; она не превращается в вычислимую истину.",
      "Сформулируй реальный контрпример. Если условие пока невозможно проверить, вынеси вопрос в fog и укажи, что должно проясниться. Уже проверяемый, но заблокированный ISC остаётся ISC.",
      "Перечитай весь набор: покрывает ли он обещанный результат? Выдели отдельные вопросы работы по возможным причинам и независимым результатам проверок.",
    ],
    example: {
      idealState:"Клиент может проверить заявление о публикации конкретного Git-тега.",
      criteria:[
        {id:"ISC-1",criterion:"Верный доступный тег получает подтверждение.",probe:{type:"manual",check:"Проверить известный тег с ожидаемым SHA.",threshold:"eligible",tool:"git-release-claim"}},
        {id:"ISC-2",criterion:"Отсутствующий тег получает удержание заявления.",probe:{type:"manual",check:"Проверить заведомо отсутствующий тег.",threshold:"hold",tool:"git-release-claim"}},
      ],
      fog:[{id:"F-1",question:"Как воспроизводимо отделить недоступность источника от отсутствия тега?",resolveWhen:"Определены условия контролируемой ошибки транспорта."}],
    },
    draftFindings: structuralObservations(input),
    boundary: "Черновик и вопросы не являются свидетельством достижения. Факты собираются отдельными проверками; решение остаётся у агента.",
  };
}

export function review(draft) {
  return {
    scope:"inferential-review-questions",
    sources,
    idealState:draft.idealState,
    observedStructure:structuralObservations(draft),
    criterionQuestions:draft.criteria.map(({id,criterion,probe})=>({
      criterionId:id,
      criterion,
      probe:probe??null,
      questions:[
        "Какие части этого утверждения могут получить разные результаты в одной ситуации? Выдели независимо опровержимые условия.",
        "Какое конкретное наблюдение заставит признать именно этот критерий ложным? Названы ли проверка, порог и средство?",
        "Какой важный контрпример проходит текущую проверку, хотя обещанная перемена для получателя не произошла?",
        "Что этот ISC подтверждает относительно желаемого результата? Достаточен ли смысл проверки, или она доказывает лишь промежуточный технический шаг?",
      ],
    })),
    coverageQuestions:[
      "Назови каждую часть idealState, которая имеет значение для получателя. Укажи явные ID критериев, проверяющие эти части. Отсутствие связи означает неизвестность.",
      "Какие in-scope вопросы ещё не удаётся превратить в проверку? Уточни их или явно исключи, прежде чем считать весь результат доказанным.",
      "Какие критерии или проверки проверяют один факт дважды, а какие отдельные независимые факты? Раздели вопросы циклов по этому различию.",
    ],
    boundary:"Структурные находки вычислены по переданному черновику. Смысловую атомарность, покрытие и прохождение проверки устанавливает агент на конкретных фактах. Этот ответ не выдаёт verdict и не изменяет историю.",
  };
}
