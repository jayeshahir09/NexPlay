package com.cardarena.games.common;

import java.util.List;

public record GameActionRequest(
        ActionType type,
        String cardCode,
        String suit,
        Integer bidAmount,
        String partnerCardCode,
        List<String> partnerCardCodes
) {
    public GameActionRequest(
            ActionType type,
            String cardCode,
            String suit,
            Integer bidAmount,
            String partnerCardCode
    ) {
        this(type, cardCode, suit, bidAmount, partnerCardCode, null);
    }

    public enum ActionType {
        SELECT_HIDE_TRUMP,
        PLACE_BID,
        PASS_BID,
        SELECT_TRUMP_AND_PARTNER,
        PLAY_CARD
    }
}
