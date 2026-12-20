package com.friendshiphigh.head;

import org.apache.poi.xwpf.usermodel.ParagraphAlignment;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFRun;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;

/**
 * Generates clean official Friendship High School .docx letters using Apache POI.
 */
@Component
public class DocxLetterGenerator {

    public static final String DOCX_MIME_TYPE =
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    public byte[] generateLetter(String title, String bodyText, String signatoryName) {
        try (XWPFDocument document = new XWPFDocument();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {

            // Letterhead
            XWPFParagraph header = document.createParagraph();
            header.setAlignment(ParagraphAlignment.CENTER);
            XWPFRun schoolRun = header.createRun();
            schoolRun.setBold(true);
            schoolRun.setFontSize(14);
            schoolRun.setText("FRIENDSHIP HIGH SCHOOL");
            schoolRun.addBreak();

            XWPFRun officeRun = header.createRun();
            officeRun.setFontSize(10);
            officeRun.setColor("555555");
            officeRun.setText("OFFICE OF THE HEADMASTER");
            officeRun.addBreak();

            // Date
            XWPFParagraph dateParagraph = document.createParagraph();
            dateParagraph.setAlignment(ParagraphAlignment.RIGHT);
            XWPFRun dateRun = dateParagraph.createRun();
            dateRun.setFontSize(10);
            dateRun.setText(LocalDate.now().format(DateTimeFormatter.ofPattern("d MMMM yyyy")));

            // Subject / Title
            if (title != null && !title.isBlank()) {
                XWPFParagraph titleParagraph = document.createParagraph();
                XWPFRun titleRun = titleParagraph.createRun();
                titleRun.setBold(true);
                titleRun.setFontSize(12);
                titleRun.setText(title.trim());
            }

            // Body paragraphs
            String normalizedBody = bodyText == null ? "" : bodyText.replace("\r\n", "\n");
            for (String block : normalizedBody.split("\n\n+")) {
                String trimmed = block.trim();
                if (trimmed.isEmpty()) {
                    continue;
                }
                XWPFParagraph p = document.createParagraph();
                String[] lines = trimmed.split("\n");
                for (int i = 0; i < lines.length; i++) {
                    XWPFRun run = p.createRun();
                    run.setFontSize(11);
                    run.setText(lines[i]);
                    if (i < lines.length - 1) {
                        run.addBreak();
                    }
                }
            }

            // Sign-off footer
            if (signatoryName != null && !signatoryName.isBlank()) {
                XWPFParagraph signParagraph = document.createParagraph();
                signParagraph.setSpacingBefore(240);
                XWPFRun signRun = signParagraph.createRun();
                signRun.setFontSize(11);
                signRun.setBold(true);
                signRun.setText(signatoryName);
                signRun.addBreak();
                XWPFRun roleRun = signParagraph.createRun();
                roleRun.setFontSize(10);
                roleRun.setText("Headmaster — Friendship High School");
            }

            document.write(out);
            return out.toByteArray();
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to generate DOCX letter", ex);
        }
    }
}
