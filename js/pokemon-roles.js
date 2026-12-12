function getSpeedFactor(speed) {
  // Clamp extreme outliers to match Smogon's 0.00 - 1.00 bounds
  if (speed <= 15) return 0;
  if (speed >= 155) return 1;

  // Calibrated sigmoid: midpoint ~74 Base Speed, steepness 0.055
  const sf = 1 / (1 + Math.exp(-0.055 * (speed - 74)));
  return Number(sf.toFixed(4));
}

function normalizeStats(stats) {
    return {
        hp: stats.hp / 4 + 18,
        attack: stats.attack + 18,
        defense: stats.defense + 18,
        "special-attack": stats["special-attack"] + 18,
        "special-defense": stats["special-defense"] + 18,
        SF: getSpeedFactor(stats.speed)
    };
}

function calculatePT(hp, def) {
    return (hp * def) / 35;
}

function calculateST(hp, spd) {
    return (hp * spd) / 35;
}

function calculatePS(atk, sf) {
    return atk * (atk * sf + 315) / (atk * (1-sf) + 315);
}

function calculateSS(spa, sf) {
    return spa * (spa * sf + 315) / (spa * (1-sf) + 315);
}

function calculateODB(ps, ss, pt, st) {
    return Math.round(55 * Math.log(
            Math.max(ps, ss) / Math.max(pt, st)
        ) * 10
    ) / 10;
}


function calculatePSB(pt, ps, st, ss) {
    return Math.round(
        55 * Math.log((pt * ps) / (st * ss)) * 10
    ) / 10;
}

const odbRanges = [
    {
        role: "Absolutely towards offense",
        odb: {min: 40.1, max: Infinity}
    },
    {
        role: "Strongly towards offense",
        odb: {min: 30, max: 40}
    },
    {
        role: "Towards offense",
        odb: {min: 20, max: 29.9}
    },
    {
        role: "Moderately towards offense",
        odb: {min: 10, max: 19.9}
    },
    {
        role: "Slightly towards offense",
        odb: {min: 5.1, max: 9.9}
    },
    {
        role: "Equally in offense and defense",
        odb: {min: -5, max: 5}
    },
    {
        role: "Slightly towards defense",
        odb: {min: -9.9, max: -5.1}
    },
    {
        role: "Moderately towards defense",
        odb: {min: -19.9, max: -10}
    },
    {
        role: "Towards defense",
        odb: {min: -29.9, max: -20}
    },
    {
        role: "Strongly towards defense",
        odb: {min: -40, max: -30}
    },
    {
        role: "Absolutely towards defense",
        odb: {min: -Infinity, max: -40.1}
    }
]

const psbRanges = [
    {
        role: "Absolutely towards physical",
        psb: {min: 40.1, max: Infinity}
    },
    {
        role: "Strongly towards physical",
        psb: {min: 30, max: 40}
    },
    {
        role: "Towards physical",
        psb: {min: 20, max: 29.9}
    },
    {
        role: "Moderately towards physical",
        psb: {min: 10, max: 19.9}
    },
    {
        role: "Slightly towards physical",
        psb: {min: 5.1, max: 9.9}
    },
    {
        role: "Equally in physical and special",
        psb: {min: -5, max: 5}
    },
    {
        role: "Slightly towards special",
        psb: {min: -9.9, max: -5.1}
    },
    {
        role: "Moderately towards special",
        psb: {min: -19.9, max: -10}
    },
    {
        role: "Towards special",
        psb: {min: -29.9, max: -20}
    },
    {
        role: "Strongly towards special",
        psb: {min: -40, max: -30}
    },
    {
        role: "Absolutely towards special",
        psb: {min: -Infinity, max: -40.1}
    }
]


function calculateBattleRole(odb, psb) {

    // Determine offensive/defensive orientation
    let orientation;

    if (odb >= 10) {
        orientation = "offensive";
    } else if (odb <= -10) {
        orientation = "defensive";
    } else {
        orientation = "balanced";
    }

    // Determine physical/special orientation
    let damageType;

    if (psb >= 10) {
        damageType = "physical";
    } else if (psb <= -10) {
        damageType = "special";
    } else {
        damageType = "balanced";
    }

    if (damageType == "balanced") {
        if (orientation === "offensive") return "Mixed Sweeper";
        if (orientation === "defensive") return "Mixed Wall";
        return "Balanced";
    }

    if (damageType === "physical") {
        if (orientation === "offensive") return "Physical Sweeper";
        if (orientation === "defensive") return "Physical Wall";
        return "Balanced Physical";
    }

    if (damageType === "special") {
        if (orientation === "offensive") return "Special Sweeper";
        if (orientation === "defensive") return "Special Wall";
        return "Balanced Special";
    }

}

function calculatePokemonRole(stats) {
    const normalized = normalizeStats(stats);
    const pt = calculatePT(normalized.hp, normalized.defense);
    const st = calculateST(normalized.hp, normalized["special-defense"]);
    const ps = calculatePS(normalized.attack, normalized.SF);
    const ss = calculateSS(normalized["special-attack"], normalized.SF);
    const odb = calculateODB(ps, ss, pt, st);
    const psb = calculatePSB(pt, ps, st, ss);
    const odbRole = odbRanges.find(range =>
        odb >= range.odb.min && odb <= range.odb.max
    )?.role;
    const psbRole = psbRanges.find(range =>
        psb >= range.psb.min && psb <= range.psb.max
    )?.role;

    return {
        odb,
        odbRole,
        psb,
        psbRole,
        battleRole: calculateBattleRole(odb, psb)
    };
}

const speedRanges = [
    {
        role: "Horrible (0-50)",
        speed: {min: 0, max: 50}
    },
    {
        role: "Middling (51-80)",
        speed: {min: 51, max: 80}
    },
    {
        role: "Average (81-99)",
        speed: {min: 81, max: 99}
    },
    {
        role: "Fast (100-115)",
        speed: {min: 100, max: 115}
    },
    {
        role: "Insane (116+)",
        speed: {min: 116, max: Infinity}
    }
]

function calculateSpeedRole(speed) {
    const speedRole = speedRanges.find(range=>
        speed >= range.speed.min && speed <= range.speed.max
    )
    return speedRole;
}

