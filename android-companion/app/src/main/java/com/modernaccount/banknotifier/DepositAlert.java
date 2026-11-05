package com.modernaccount.banknotifier;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class DepositAlert {
    static final String ACCOUNT_SUFFIX = "7917";
    private static final Pattern AMOUNT = Pattern.compile("입금\\s*([0-9][0-9,]*)\\s*원");
    private static final Pattern ACCOUNT = Pattern.compile("(?:입출금통장|통장|계좌)[^\\n()]*\\((\\d{4})\\)");
    private static final Pattern SENDER = Pattern.compile("(?:^|\\n)\\s*([^\\n]+?)\\s*(?:→|->)\\s*(?:입출금통장|통장|계좌)", Pattern.MULTILINE);

    final String sender;
    final long amount;
    final String originalText;

    private DepositAlert(String sender, long amount, String originalText) {
        this.sender = sender;
        this.amount = amount;
        this.originalText = originalText;
    }

    static DepositAlert parse(String text) {
        String normalized = text == null ? "" : text.replace("\r\n", "\n").replace('\r', '\n').trim();
        Matcher amount = AMOUNT.matcher(normalized);
        Matcher account = ACCOUNT.matcher(normalized);
        Matcher sender = SENDER.matcher(normalized);
        if (!amount.find() || !account.find() || !ACCOUNT_SUFFIX.equals(account.group(1)) || !sender.find()) return null;
        try {
            long value = Long.parseLong(amount.group(1).replace(",", ""));
            String name = sender.group(1).trim();
            if (value <= 0 || name.isEmpty()) return null;
            return new DepositAlert(name, value, normalized);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }
}
