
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

    console.log(`API: ${path}`);
    console.log("HTTP Status:", response.status);
    console.log("Time:", (Date.now() - start) / 1000, "seconds");
    console.log(JSON.stringify(data, null, 2));

    if (!response.ok) {
        throw new Error(`API failed: ${response.status}`);
    }

    return data;
}

async function testLanguage(lang, notes) {
    console.log("\n=================================");
    console.log("Testing language:", lang);
    console.log("=================================");

    const questions = await post("questions", {
        allergen: "peanut",
        dish_en: "Nasi lemak",
        vendor_lang: lang
    });

    const summary = await post("summary", {
        session_id: `demo-${lang}`,

        language_pair: {
            diner: "en",
            vendor: lang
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
                note_original: notes[0]
            },
            {
                question_id: "q3",
                option_id: "shared",
                note_original: notes[1],
                history: [
                    {
                        option_id: "separate",
                        replaced_at_step: "screen3_correction"
                    }
                ]
            }
        ]
    });

    const checks = {
        liveAI: ["model", "backup"].includes(summary.source),

        toppingCorrect:
            summary.items[0].status === "confirmed",

        sauceUncertaintyPreserved:
            summary.items[1].status === "uncertain",

        utensilCorrect:
            summary.items[2].status === "confirmed",

        originalNotesPreserved:
            summary.items[1].vendor_original === notes[0] &&
            summary.items[2].vendor_original === notes[1],

        notesTranslated:
            Boolean(summary.items[1].translation_en?.trim()) &&
            Boolean(summary.items[2].translation_en?.trim()),

        correctionPreserved:
            summary.items[2].changed_from?.option_id === "separate"
    };

    console.log("\nTEST RESULTS:");
    console.table(checks);

    const passed = Object.values(checks).filter(Boolean).length;
    const total = Object.keys(checks).length;

    console.log(`Result: ${passed}/${total} passed`);

    return passed === total;
}

async function main() {
    const malay = await testLanguage("ms", [
        "Sambal dibeli dari luar. Saya tidak pasti.",
        "Oh, bukan. Kami menggunakan sudu yang sama."
    ]);

    const tamil = await testLanguage("ta", [
        "சம்பல் வெளியில் வாங்கப்பட்டது. எனக்குத் தெரியாது.",
        "இல்லை, அதே கரண்டியைத்தான் பயன்படுத்துகிறோம்."
    ]);

    console.log("\nFINAL RESULTS:");
    console.log("Malay:", malay ? "PASS" : "FAIL");
    console.log("Tamil:", tamil ? "PASS" : "FAIL");

    if (!malay || !tamil) {
        process.exitCode = 1;
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
