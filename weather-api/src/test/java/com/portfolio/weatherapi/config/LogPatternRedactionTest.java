package com.portfolio.weatherapi.config;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.LoggerContext;
import ch.qos.logback.classic.PatternLayout;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.LoggingEvent;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.logging.logback.ColorConverter;
import org.springframework.boot.logging.logback.ExtendedWhitespaceThrowableProxyConverter;
import org.yaml.snakeyaml.Yaml;

import java.io.InputStream;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Acceptance (red) tests: the real logging.pattern.console must mask appid= values. */
class LogPatternRedactionTest {

    private static final String SECRET = "SECRETKEY123";
    private static final String PROVIDER_URL =
            "https://api.openweathermap.org/data/2.5/weather?q=x&appid=" + SECRET;

    private LoggerContext context;
    private PatternLayout layout;

    @BeforeEach
    void buildLayoutFromApplicationYml() throws Exception {
        context = new LoggerContext();
        layout = new PatternLayout();
        layout.setContext(context);
        layout.setPattern(consolePattern());
        layout.getInstanceConverterMap().put("clr", ColorConverter.class.getName());
        layout.getInstanceConverterMap().put("wEx", ExtendedWhitespaceThrowableProxyConverter.class.getName());
        layout.start();
    }

    @SuppressWarnings("unchecked")
    private static String consolePattern() throws Exception {
        try (InputStream in = LogPatternRedactionTest.class.getClassLoader()
                .getResourceAsStream("application.yml")) {
            assertThat(in).as("application.yml on classpath").isNotNull();
            Map<String, Object> root = new Yaml().load(in);
            Map<String, Object> logging = (Map<String, Object>) root.get("logging");
            Map<String, Object> pattern = (Map<String, Object>) logging.get("pattern");
            return (String) pattern.get("console");
        }
    }

    private ILoggingEvent event(String message, Throwable error) {
        Logger logger = context.getLogger("test.Logger");
        LoggingEvent e = new LoggingEvent(Logger.class.getName(), logger, Level.ERROR, message, error, null);
        return e;
    }

    @Test
    @DisplayName("mensagem com appid= sai mascarada")
    void masksMessage() {
        String out = layout.doLayout(event("GET " + PROVIDER_URL, null));

        assertThat(out).doesNotContain(SECRET);
        assertThat(out).contains("appid=***");
        assertThat(out).contains("q=x");
    }

    @Test
    @DisplayName("stack trace com appid= na mensagem da excecao sai mascarado")
    void masksStackTrace() {
        Exception error = new IllegalStateException("falha em " + PROVIDER_URL);

        String out = layout.doLayout(event("Unhandled exception", error));

        assertThat(out).contains("IllegalStateException");
        assertThat(out).doesNotContain(SECRET);
        assertThat(out).contains("appid=***");
    }
}
