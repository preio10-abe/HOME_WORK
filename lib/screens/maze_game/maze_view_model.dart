import 'package:flutter/material.dart';
import 'package:home_work/screens/maze_game/maze_model.dart';

class MazeViewModel extends ChangeNotifier {
  final MazeModel _mazeModel = MazeModel(5, 5);

  MazeModel get maze => _mazeModel;

  void moveUp() {
    _mazeModel.movePlayer(-1, 0);
  }

  void moveDown() {
    _mazeModel.movePlayer(1, 0);
  }

  void moveLeft() {
    _mazeModel.movePlayer(0, -1);
  }

  void moveRight() {
    _mazeModel.movePlayer(0, 1);
  }
}