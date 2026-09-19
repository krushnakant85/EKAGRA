package com.studentlifeos.engine.calculator;

import java.util.Locale;

/**
 * Implements Mifflin-St Jeor BMR, TDEE, and calorie target calculations.
 */
public class CalorieCalculator {

    public static final double MULTIPLIER_SEDENTARY = 1.20;
    public static final double MULTIPLIER_LIGHT = 1.375;
    public static final double MULTIPLIER_MODERATE = 1.55;
    public static final double MULTIPLIER_VERY_ACTIVE = 1.725;
    public static final double MULTIPLIER_EXTREMELY_ACTIVE = 1.90;

    /**
     * Get activity multiplier based on activity level string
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
     * Calculate BMR, TDEE, and calorie targets.
     *
     * @param age           Age in years (13-100)
     * @param gender        Gender ("male" or "female")
     * @param heightCm      Height in centimeters (50-250)
     * @param weightKg      Weight in kilograms (20-300)
     * @param activityLevel Activity level string
     * @return CalorieResult with rounded values
     */
    public static CalorieResult calculate(int age, String gender, double heightCm, double weightKg, String activityLevel) {
        if (age < 13 || age > 100) {
            throw new IllegalArgumentException("Age must be between 13 and 100.");
        }
        if (heightCm < 50 || heightCm > 250) {
            throw new IllegalArgumentException("Height must be between 50 and 250 cm.");
        }
        if (weightKg < 20 || weightKg > 300) {
            throw new IllegalArgumentException("Weight must be between 20 and 300 kg.");
        }
        if (gender == null || gender.trim().isEmpty()) {
            throw new IllegalArgumentException("Gender is required.");
        }

        String normalizedGender = gender.trim().toLowerCase(Locale.ROOT);
        double bmrBase = (10.0 * weightKg) + (6.25 * heightCm) - (5.0 * age);
        double bmr;

        if ("male".equals(normalizedGender)) {
            bmr = bmrBase + 5.0;
        } else if ("female".equals(normalizedGender)) {
            bmr = bmrBase - 161.0;
        } else {
            throw new IllegalArgumentException("BMR calculation requires selecting Male or Female for this formula.");
        }

        double multiplier = getActivityMultiplier(activityLevel);
        double tdee = bmr * multiplier;

        long roundedBmr = Math.round(bmr);
        long roundedTdee = Math.round(tdee);
        long maintenance = roundedTdee;
        long moderateDeficit = maintenance - 300;
        long moderateSurplus = maintenance + 300;

        return new CalorieResult(roundedBmr, roundedTdee, maintenance, moderateDeficit, moderateSurplus);
    }
}
