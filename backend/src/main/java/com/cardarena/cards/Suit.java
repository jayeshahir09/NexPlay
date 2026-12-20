package com.cardarena.cards;

public enum Suit {
    SPADES("S", "♠", true, 0),
    HEARTS("H", "♥", false, 1),
    CLUBS("C", "♣", true, 2),
    DIAMONDS("D", "♦", false, 3);

    private final String code;
    private final String symbol;
    private final boolean black;
    private final int displayOrder;

    Suit(String code, String symbol, boolean black, int displayOrder) {
        this.code = code;
        this.symbol = symbol;
        this.black = black;
        this.displayOrder = displayOrder;
    }

    public String getCode() { return code; }
    public String getSymbol() { return symbol; }
    public boolean isBlack() { return black; }
    public int getDisplayOrder() { return displayOrder; }

    public static Suit fromCode(String code) {
        for (Suit s : values()) {
            if (s.code.equalsIgnoreCase(code) || s.name().equalsIgnoreCase(code)) {
                return s;
            }
        }
        throw new IllegalArgumentException("Unknown suit: " + code);
    }
}
