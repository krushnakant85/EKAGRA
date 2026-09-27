package com.studentlifeos.engine.calculator;

import java.util.Locale;

/**
 * Implements Mifflin-St Jeor BMR, TDEE, and calorie target calculations.
 * Thread-safe and dependency-free.
 */
public class CalorieCalculator {

    // Activity level multipliers based on standard nutritional guidelines
    public static final double MULTIPLIER_SEDENTARY = 1.20;
    public static final double MULTIPLIER_LIGHT = 1.375;
    public static final double MULTIPLIER_MODERATE = 1.55;
    public static final double MULTIPLIER_VERY_ACTIVE = 1.725;
    public static final double MULTIPLIER_EXTREMELY_ACTIVE = 1.90;

    // Physiological boundary constraints
    public static final int MIN_AGE = 13;
    public static final int MAX_AGE = 100;
    public static final double MIN_HEIGHT_CM = 50.0;
    public static final double MAX_HEIGHT_CM = 250.0;
    public static final double MIN_WEIGHT_KG = 20.0;
    public static final double MAX_WEIGHT_KG = 300.0;

    // Caloric adjustment targets
    public static final long CALORIE_DEFICIT_DELTA = 300L;
    public static final long CALORIE_SURPLUS_DELTA = 300L;

    /**
     * Get activity multiplier based on activity level string.
     *
     * @param activityLevel String activity level identifier
     * @return Multiplier value
     * @throws IllegalArgumentException if activity level is null, empty, or unknown
     */
    public static double getActivityMultiplier(String activityLevel) {
        if (activityLevel == null || activityLevel.trim().isEmpty()) {
            throw new IllegalArgumentException("Activity level is required.");
        }

        String normalized = activityLevel.trim().toLowerCase(Locale.ROOT);
        switch (normalized) {
            case "sedentary":
                return MULTIPLIER_SEDENTARY;
            case "light":
                return MULTIPLIER_LIGHT;
            case "moderate":
                return MULTIPLIER_MODERATE;
            case "very_active":
                return MULTIPLIER_VERY_ACTIVE;
            case "extremely_active":
                return MULTIPLIER_EXTREMELY_ACTIVE;
            default:
                throw new IllegalArgumentException("Invalid activity level: " + activityLevel +
                    ". Must be one of: sedentary, light, moderate, very_active, extremely_active.");
        }
    }

    /**
     * Calculate BMR, TDEE, and calorie targets using the Mifflin-St Jeor formula.
     *
     * @param age           Age in years (13-100)
     * @param gender        Gender ("male" or "female")
     * @param heightCm      Height in centimeters (50-250)
     * @param weightKg      Weight in kilograms (20-300)
     * @param activityLevel Activity level string
     * @return CalorieResult with rounded values
     * @throws IllegalArgumentException on any invalid, missing, or out-of-range parameters
     */
    public static CalorieResult calculate(int age, String gender, double heightCm, double weightKg, String activityLevel) {
        // 1. Age validation
        if (age < MIN_AGE || age > MAX_AGE) {
            throw new IllegalArgumentException("Age must be between " + MIN_AGE + " and " + MAX_AGE + ".");
        }

        // 2. Height validation
        if (Double.isNaN(heightCm) || Double.isInfinite(heightCm) || heightCm < MIN_HEIGHT_CM || heightCm > MAX_HEIGHT_CM) {
            throw new IllegalArgumentException("Height must be between " + (int) MIN_HEIGHT_CM + " and " + (int) MAX_HEIGHT_CM + " cm.");
        }

        // 3. Weight validation
        if (Double.isNaN(weightKg) || Double.isInfinite(weightKg) || weightKg < MIN_WEIGHT_KG || weightKg > MAX_WEIGHT_KG) {
            throw new IllegalArgumentException("Weight must be between " + (int) MIN_WEIGHT_KG + " and " + (int) MAX_WEIGHT_KG + " kg.");
        }

        // 4. Gender validation
        if (gender == null || gender.trim().isEmpty()) {
            throw new IllegalArgumentException("Gender is required.");
        }

        String normalizedGender = gender.trim().toLowerCase(Locale.ROOT);
        if (!"male".equals(normalizedGender) && !"female".equals(normalizedGender)) {
            throw new IllegalArgumentException("BMR calculation requires selecting Male or Female for this formula.");
        }

        // 5. Activity level validation & multiplier lookup
        double multiplier = getActivityMultiplier(activityLevel);

        // 6. Base Mifflin-St Jeor calculation: 10*weight + 6.25*height - 5*age
        double bmrBase = (10.0 * weightKg) + (6.25 * heightCm) - (5.0 * age);
        double bmr = "male".equals(normalizedGender) ? (bmrBase + 5.0) : (bmrBase - 161.0);

        // 7. Total Daily Energy Expenditure (TDEE)
        double tdee = bmr * multiplier;

        // 8. Rounded target values
        long roundedBmr = Math.round(bmr);
        long roundedTdee = Math.round(tdee);
        long maintenance = roundedTdee;
        long moderateDeficit = maintenance - CALORIE_DEFICIT_DELTA;
        long moderateSurplus = maintenance + CALORIE_SURPLUS_DELTA;

        return new CalorieResult(roundedBmr, roundedTdee, maintenance, moderateDeficit, moderateSurplus);
    }
}
