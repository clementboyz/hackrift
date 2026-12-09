async function post(path, body) {
    const start = Date.now();

    const response = await fetch(
        `http://localhost:3000/api/${path}`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(body)
        }
    );

    const data = await response.json();

    console.log(`\nAPI: ${path}`);
    console.log("HTTP Status:", response.status);
    console.log("Time:", (Date.now() - start) / 1000, "seconds");
    console.log(JSON.stringify(data, null, 2));

    if (!response.ok) {
        throw new Error(`API failed: ${response.status}`);
    }

    return data;
}

async function main() {
    const questions = await post("questions", {
        allergen: "peanut",
        dish_en: "Nasi lemak",
        vendor_lang: "zh-Hans"
    });

    await post("summary", {
        session_id: "demo-001",

        language_pair: {
            diner: "en",
            vendor: "zh-Hans"
        },

        allergy: {
            allergen: "peanut",
            strictness: "trace"
        },

        dish: {
            name_en: "Nasi lemak",
            name_vendor: questions.dish_vendor
        },

        questions: questions.questions,

        answers: [
            {
                question_id: "q1",
                option_id: "yes_removable",
                note_original: null
            },
            {
                question_id: "q2",
                option_id: "unknown",
                note_original: "参巴是外面买的，我不清楚。"
            },
            {
                question_id: "q3",
                option_id: "shared",
                note_original: "啊，不对，是同一个勺子。",
                history: [
                    {
                        option_id: "separate",
                        replaced_at_step: "screen3_correction"
                    }
                ]
            }
        ]
    });
}

main().catch(console.error);