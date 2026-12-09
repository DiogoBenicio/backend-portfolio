package com.portfolio.weatherapi.adapter.out.postgres;

import org.hibernate.resource.jdbc.spi.StatementInspector;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/** StatementInspector de teste: registra o SQL que o Hibernate gera, para conferir a expressão de cidade. */
public class SqlCapture implements StatementInspector {

    static final List<String> SQL = new CopyOnWriteArrayList<>();

    static void clear() {
        SQL.clear();
    }

    @Override
    public String inspect(String sql) {
        SQL.add(sql);
        return sql;
    }
}
